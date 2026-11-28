import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ProjectInvitationService } from "../services/project-invitation.service";
import {
  decryptInvitationToken,
  hashInvitationToken,
} from "../utils/invitation-tokens";

const projectId = "bc3b2fd3-cc39-4e56-9cf9-94b0fac194ce";
const actorId = "c9785d2f-874b-4e29-9a30-82b48c7c5648";
const invitationId = "bb6b80f3-52df-4f06-afc5-975526683f9a";
const encryptionKey = randomBytes(32).toString("base64");
const now = new Date("2026-11-24T10:00:00.000Z");

function createInvitationService() {
  const transaction = {
    project: {
      findUnique: vi.fn().mockResolvedValue({ id: projectId, name: "Course project" }),
    },
    projectMember: {
      findFirst: vi.fn(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve("role" in where
          ? { id: "leader-member-id", displayName: "Project Leader" }
          : null),
      ),
      create: vi.fn().mockResolvedValue({ id: "new-member-id" }),
    },
    projectInvitation: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn(),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: invitationId,
          acceptedAt: null,
          createdAt: now,
          ...data,
        }),
      ),
      update: vi.fn().mockResolvedValue({}),
    },
    emailOutbox: {
      create: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: actorId,
        fullName: "Project Member",
        email: "member@example.com",
        status: "active",
      }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({}),
    },
    $queryRaw: vi.fn().mockResolvedValue([{ id: invitationId }]),
  };
  const prisma = {
    $transaction: vi.fn(async (callback: (client: typeof transaction) => Promise<unknown>) =>
      callback(transaction),
    ),
  } as unknown as PrismaClient;
  const service = new ProjectInvitationService(prisma, encryptionKey, () => now);
  return { service, transaction };
}

describe("ProjectInvitationService", () => {
  it("creates normalized email invitations and stores the token encrypted in the outbox", async () => {
    const { service, transaction } = createInvitationService();

    const invitations = await service.createInvitations(projectId, actorId, [
      " Member@Example.com ",
      "member@example.com",
    ]);

    expect(invitations).toHaveLength(1);
    expect(invitations[0]).toMatchObject({
      id: invitationId,
      email: "member@example.com",
      status: "pending",
      emailStatus: "queued",
    });
    expect(transaction.projectInvitation.create).toHaveBeenCalledOnce();
    expect(transaction.emailOutbox.create).toHaveBeenCalledOnce();
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: "invitation.created",
        entityType: "invitation",
        projectName: "Course project",
      }),
    }));
    expect(transaction.auditLog.create.mock.calls[0][0].data).not.toHaveProperty("email");

    const invitationData = transaction.projectInvitation.create.mock.calls[0][0].data;
    const outboxData = transaction.emailOutbox.create.mock.calls[0][0].data;
    const token = decryptInvitationToken({
      ciphertext: outboxData.tokenCiphertext,
      iv: outboxData.tokenIv,
      authTag: outboxData.tokenAuthTag,
    }, encryptionKey);

    expect(invitationData.tokenHash).toBe(hashInvitationToken(token));
    expect(outboxData).not.toHaveProperty("token");
  });

  it("rejects an address that is already an active project member", async () => {
    const { service, transaction } = createInvitationService();
    transaction.projectMember.findFirst.mockImplementation(({ where }) =>
      Promise.resolve("role" in where
        ? { id: "leader-member-id", displayName: "Project Leader" }
        : { id: "existing-member-id", displayName: "Existing Member" }),
    );

    await expect(service.createInvitations(projectId, actorId, ["member@example.com"]))
      .rejects.toMatchObject({ statusCode: 409, code: "invitation_unavailable" });
    expect(transaction.projectInvitation.create).not.toHaveBeenCalled();
    expect(transaction.emailOutbox.create).not.toHaveBeenCalled();
  });

  it("records invitation resend and revoke actions without storing recipient email", async () => {
    const resend = createInvitationService();
    resend.transaction.projectInvitation.findFirst.mockResolvedValue({
      id: invitationId,
      status: "pending",
      expiresAt: new Date(now.getTime() + 60_000),
      email: "member@example.com",
    });

    await resend.service.resendInvitation(projectId, invitationId, actorId);

    expect(resend.transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        actorUserId: actorId,
        action: "invitation.resent",
        entityType: "invitation",
        entityId: invitationId,
        projectName: "Course project",
      }),
    }));
    expect(resend.transaction.auditLog.create.mock.calls[0][0].data).not.toHaveProperty("email");

    const revoke = createInvitationService();
    revoke.transaction.projectInvitation.findFirst.mockResolvedValue({
      id: invitationId,
      status: "pending",
      expiresAt: new Date(now.getTime() + 60_000),
    });

    await revoke.service.revokeInvitation(projectId, invitationId, actorId);

    expect(revoke.transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        actorUserId: actorId,
        action: "invitation.revoked",
        entityType: "invitation",
        entityId: invitationId,
        projectName: "Course project",
      }),
    }));
  });

  it("requires the invitation's email to match the authenticated account", async () => {
    const { service, transaction } = createInvitationService();
    transaction.projectInvitation.findUnique.mockResolvedValue({
      id: invitationId,
      projectId,
      email: "different@example.com",
      status: "pending",
      expiresAt: new Date(now.getTime() + 60_000),
    });

    await expect(service.acceptInvitation(actorId, "A".repeat(43)))
      .rejects.toMatchObject({
        statusCode: 403,
        code: "invitation_email_mismatch",
      });
    expect(transaction.projectMember.create).not.toHaveBeenCalled();
    expect(transaction.projectInvitation.update).not.toHaveBeenCalled();
  });

  it("adds a verified matching user as a member and consumes the invitation", async () => {
    const { service, transaction } = createInvitationService();
    transaction.projectInvitation.findUnique.mockResolvedValue({
      id: invitationId,
      projectId,
      email: "member@example.com",
      status: "pending",
      expiresAt: new Date(now.getTime() + 60_000),
      project: { name: "Course project" },
    });

    await expect(service.acceptInvitation(actorId, "A".repeat(43))).resolves.toEqual({
      expired: false,
      projectId,
      memberId: "new-member-id",
    });
    expect(transaction.projectMember.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        projectId,
        userId: actorId,
        memberType: "registered",
        role: "member",
        status: "active",
      }),
    }));
    expect(transaction.projectInvitation.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: invitationId },
      data: expect.objectContaining({ status: "accepted", usedCount: 1 }),
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        actorUserId: actorId,
        action: "invitation.accepted",
        entityType: "invitation",
        projectName: "Course project",
      }),
    }));
  });
});
