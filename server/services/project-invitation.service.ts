import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../utils/errors";
import {
  createInvitationToken,
  encryptInvitationToken,
  hashInvitationToken,
} from "../utils/invitation-tokens";
import { writeAuditLog } from "./audit-log.service";

const invitationSummarySelection = {
  id: true,
  email: true,
  status: true,
  emailStatus: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
} satisfies Prisma.ProjectInvitationSelect;

const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export type InvitationSummary = Prisma.ProjectInvitationGetPayload<{
  select: typeof invitationSummarySelection;
}>;

type CreatedInvitation = {
  email: string;
  tokenHash: string;
  expiresAt: Date;
  encryptedToken: ReturnType<typeof encryptInvitationToken>;
};

export class ProjectInvitationService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly encryptionKey?: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createInvitations(projectId: string, actorUserId: string, rawEmails: string[]) {
    const encryptionKey = this.requireEncryptionKey();
    const emails = [...new Set(rawEmails.map((email) => email.trim().toLowerCase()))];
    const invitations: CreatedInvitation[] = emails.map((email) => {
      const token = createInvitationToken();
      return {
        email,
        tokenHash: hashInvitationToken(token),
        expiresAt: new Date(this.now().getTime() + invitationLifetimeMs),
        encryptedToken: encryptInvitationToken(token, encryptionKey),
      };
    });

    try {
      const created = await this.prisma.$transaction(async (transaction) => {
        const leader = await this.requireProjectLeader(transaction, projectId, actorUserId);
        const now = this.now();
        await transaction.projectInvitation.updateMany({
          where: {
            projectId,
            status: "pending",
            expiresAt: { lte: now },
          },
          data: { status: "expired" },
        });

        for (const email of emails) {
          const existingMember = await transaction.projectMember.findFirst({
            where: {
              projectId,
              status: "active",
              OR: [
                { email: { equals: email, mode: "insensitive" } },
                { user: { is: { email: { equals: email, mode: "insensitive" } } } },
              ],
            },
            select: { id: true },
          });
          const existingInvitation = await transaction.projectInvitation.findFirst({
            where: {
              projectId,
              email: { equals: email, mode: "insensitive" },
              status: "pending",
              expiresAt: { gt: now },
            },
            select: { id: true },
          });

          if (existingMember || existingInvitation) {
            throw new AppError(
              409,
              "invitation_unavailable",
              "One or more addresses cannot be invited",
            );
          }
        }

        const createdSummaries: InvitationSummary[] = [];
        for (const { email, tokenHash, expiresAt, encryptedToken } of invitations) {
          const invitation = await transaction.projectInvitation.create({
            data: {
              projectId,
              createdByMemberId: leader.id,
              email,
              tokenHash,
              expiresAt,
              maxUses: 1,
              usedCount: 0,
              status: "pending",
              emailStatus: "queued",
            },
            select: invitationSummarySelection,
          });

          await transaction.emailOutbox.create({
            data: {
              invitationId: invitation.id,
              tokenCiphertext: encryptedToken.ciphertext,
              tokenIv: encryptedToken.iv,
              tokenAuthTag: encryptedToken.authTag,
              status: "pending",
              availableAt: now,
            },
          });
          await writeAuditLog(transaction, {
            actorUserId,
            actorName: leader.displayName,
            action: "invitation.created",
            entityType: "invitation",
            entityId: invitation.id,
            entityName: leader.projectName,
            projectId,
            projectName: leader.projectName,
          });
          createdSummaries.push(invitation);
        }

        return createdSummaries;
      });
      console.info({
        event: "invitation.queued",
        projectId,
        invitationIds: created.map((invitation) => invitation.id),
      });
      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(409, "invitation_unavailable", "One or more addresses cannot be invited");
      }
      throw error;
    }
  }

  async listInvitations(projectId: string, actorUserId: string) {
    await this.requireProjectLeader(this.prisma, projectId, actorUserId);
    await this.prisma.projectInvitation.updateMany({
      where: {
        projectId,
        status: "pending",
        expiresAt: { lte: this.now() },
      },
      data: { status: "expired" },
    });
    return this.prisma.projectInvitation.findMany({
      where: { projectId, email: { not: null } },
      orderBy: { createdAt: "desc" },
      select: invitationSummarySelection,
    });
  }

  async revokeInvitation(projectId: string, invitationId: string, actorUserId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const leader = await this.requireProjectLeader(transaction, projectId, actorUserId);
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "project_invitations"
        WHERE "id" = ${invitationId}::uuid AND "project_id" = ${projectId}::uuid
        FOR UPDATE
      `;
      const invitation = await transaction.projectInvitation.findFirst({
        where: { id: invitationId, projectId, email: { not: null } },
        select: { id: true, status: true, expiresAt: true },
      });
      if (!invitation) {
        throw new AppError(404, "invitation_not_found", "Invitation not found");
      }
      if (invitation.status !== "pending" || invitation.expiresAt <= this.now()) {
        throw new AppError(409, "invitation_not_pending", "Only pending invitations can be revoked");
      }

      const revokedAt = this.now();
      const updated = await transaction.projectInvitation.update({
        where: { id: invitation.id },
        data: { status: "revoked", revokedAt },
        select: invitationSummarySelection,
      });
      await this.cancelOutbox(transaction, invitation.id, revokedAt);
      await writeAuditLog(transaction, {
        actorUserId,
        actorName: leader.displayName,
        action: "invitation.revoked",
        entityType: "invitation",
        entityId: invitation.id,
        entityName: leader.projectName,
        projectId,
        projectName: leader.projectName,
      });
      return updated;
    });
  }

  async resendInvitation(projectId: string, invitationId: string, actorUserId: string) {
    const encryptionKey = this.requireEncryptionKey();
    const token = createInvitationToken();
    const encryptedToken = encryptInvitationToken(token, encryptionKey);

    return this.prisma.$transaction(async (transaction) => {
      const leader = await this.requireProjectLeader(transaction, projectId, actorUserId);
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "project_invitations"
        WHERE "id" = ${invitationId}::uuid AND "project_id" = ${projectId}::uuid
        FOR UPDATE
      `;
      const invitation = await transaction.projectInvitation.findFirst({
        where: { id: invitationId, projectId, email: { not: null } },
        select: { id: true, status: true, expiresAt: true, email: true },
      });
      if (!invitation) {
        throw new AppError(404, "invitation_not_found", "Invitation not found");
      }
      if (invitation.status !== "pending" || invitation.expiresAt <= this.now()) {
        throw new AppError(409, "invitation_not_pending", "Only valid pending invitations can be resent");
      }

      const now = this.now();
      await this.cancelOutbox(transaction, invitation.id, now);
      const updated = await transaction.projectInvitation.update({
        where: { id: invitation.id },
        data: {
          tokenHash: hashInvitationToken(token),
          expiresAt: new Date(now.getTime() + invitationLifetimeMs),
          emailStatus: "queued",
          revokedAt: null,
        },
        select: invitationSummarySelection,
      });
      await transaction.emailOutbox.create({
        data: {
          invitationId: invitation.id,
          tokenCiphertext: encryptedToken.ciphertext,
          tokenIv: encryptedToken.iv,
          tokenAuthTag: encryptedToken.authTag,
          status: "pending",
          availableAt: now,
        },
      });

      await writeAuditLog(transaction, {
        actorUserId,
        actorName: leader.displayName,
        action: "invitation.resent",
        entityType: "invitation",
        entityId: invitation.id,
        entityName: leader.projectName,
        projectId,
        projectName: leader.projectName,
      });

      return updated;
    });
  }

  async acceptInvitation(actorUserId: string, token: string) {
    const tokenHash = hashInvitationToken(token);
    const now = this.now();

    return this.prisma.$transaction(async (transaction) => {
      const lockedInvitations = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "project_invitations"
        WHERE "token_hash" = ${tokenHash}
        FOR UPDATE
      `;
      if (lockedInvitations.length === 0) {
        throw new AppError(404, "invitation_not_found", "Invitation is invalid or unavailable");
      }

      const invitation = await transaction.projectInvitation.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          projectId: true,
          email: true,
          status: true,
          expiresAt: true,
          project: { select: { name: true } },
        },
      });
      if (!invitation || invitation.status !== "pending") {
        throw new AppError(409, "invitation_not_pending", "Invitation is invalid or unavailable");
      }
      if (invitation.expiresAt <= now) {
        await transaction.projectInvitation.update({
          where: { id: invitation.id },
          data: { status: "expired" },
        });
        await this.cancelOutbox(transaction, invitation.id, now);
        return { expired: true as const };
      }

      const user = await transaction.user.findUnique({
        where: { id: actorUserId },
        select: { id: true, fullName: true, email: true, status: true },
      });
      if (
        !user
        || user.status !== "active"
        || !user.email
        || !invitation.email
        || user.email.toLowerCase() !== invitation.email.toLowerCase()
      ) {
        throw new AppError(403, "invitation_email_mismatch", "Sign in with the invited verified email");
      }

      let member = await transaction.projectMember.findFirst({
        where: {
          projectId: invitation.projectId,
          userId: user.id,
          status: "active",
        },
        select: { id: true },
      });
      if (!member) {
        member = await transaction.projectMember.create({
          data: {
            projectId: invitation.projectId,
            userId: user.id,
            memberType: "registered",
            displayName: user.fullName,
            email: user.email.toLowerCase(),
            role: "member",
            status: "active",
          },
          select: { id: true },
        });
      }

      await transaction.projectInvitation.update({
        where: { id: invitation.id },
        data: { status: "accepted", acceptedAt: now, usedCount: 1 },
      });
      await this.cancelOutbox(transaction, invitation.id, now);
      await writeAuditLog(transaction, {
        actorUserId: user.id,
        actorName: user.fullName,
        action: "invitation.accepted",
        entityType: "invitation",
        entityId: invitation.id,
        entityName: invitation.project.name,
        projectId: invitation.projectId,
        projectName: invitation.project.name,
      });

      return {
        expired: false as const,
        projectId: invitation.projectId,
        memberId: member.id,
      };
    });
  }

  private requireEncryptionKey(): string {
    if (!this.encryptionKey) {
      throw new AppError(
        503,
        "invitation_delivery_unavailable",
        "Invitation delivery is not configured",
      );
    }
    return this.encryptionKey;
  }

  private async requireProjectLeader(
    database: Pick<PrismaClient, "project" | "projectMember"> | Prisma.TransactionClient,
    projectId: string,
    actorUserId: string,
  ): Promise<{ id: string; displayName: string; projectName: string }> {
    const project = await database.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true },
    });
    if (!project) {
      throw new AppError(404, "project_not_found", "Project not found");
    }

    const leaderMembership = await database.projectMember.findFirst({
      where: {
        projectId,
        userId: actorUserId,
        role: "leader",
        status: "active",
      },
      select: { id: true, displayName: true },
    });
    if (!leaderMembership) {
      throw new AppError(403, "forbidden", "Only the active project leader can manage invitations");
    }

    return {
      id: leaderMembership.id,
      displayName: leaderMembership.displayName,
      projectName: project.name,
    };
  }

  private async cancelOutbox(
    transaction: Prisma.TransactionClient,
    invitationId: string,
    now: Date,
  ): Promise<void> {
    await transaction.emailOutbox.updateMany({
      where: {
        invitationId,
        status: { in: ["pending", "publishing", "published", "processing"] },
      },
      data: {
        status: "cancelled",
        tokenCiphertext: null,
        tokenIv: null,
        tokenAuthTag: null,
        processedAt: now,
      },
    });
  }

}
