import { Prisma, type PrismaClient, type User } from "@prisma/client";
import type { OAuth2Client } from "google-auth-library";
import type { AppConfig } from "../config/env";
import { AppError } from "../utils/errors";
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
} from "../utils/tokens";
import { writeAuditLog } from "./audit-log.service";

type UserResponse = Pick<User, "id" | "fullName" | "email" | "avatar" | "role">;

export type AuthResult = {
  accessToken: string;
  refreshToken: string;
  user: UserResponse;
};

type GoogleIdentity = {
  subject: string;
  email: string;
  name: string;
  picture: string | null;
};

type SessionWriter = Pick<Prisma.TransactionClient, "userSession">;

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly googleClient: OAuth2Client,
    private readonly config: AppConfig,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async loginWithGoogle(idToken: string): Promise<AuthResult> {
    const identity = await this.verifyGoogleToken(idToken);
    const provider = await this.prisma.userProvider.findUnique({
      where: {
        provider_providerUserId: {
          provider: "google",
          providerUserId: identity.subject,
        },
      },
      include: { user: true },
    });

    if (provider) {
      this.assertActive(provider.user);
      return this.createSession(provider.user);
    }

    const emailOwner = await this.prisma.user.findUnique({
      where: { email: identity.email },
    });
    if (emailOwner) {
      throw new AppError(409, "account_already_exists", "This email is already linked to another account");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            fullName: identity.name,
            email: identity.email,
            avatar: identity.picture,
          },
        });

        await transaction.userProvider.create({
          data: {
            userId: user.id,
            provider: "google",
            providerUserId: identity.subject,
            providerEmail: identity.email,
          },
        });

        await writeAuditLog(transaction, {
          actorUserId: user.id,
          actorName: user.fullName,
          action: "user.registered",
          entityType: "user",
          entityId: user.id,
          entityName: user.fullName,
        });

        return this.createSession(user, transaction);
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }

      const concurrentProvider = await this.prisma.userProvider.findUnique({
        where: {
          provider_providerUserId: {
            provider: "google",
            providerUserId: identity.subject,
          },
        },
        include: { user: true },
      });
      if (concurrentProvider) {
        this.assertActive(concurrentProvider.user);
        return this.createSession(concurrentProvider.user);
      }

      const concurrentEmailOwner = await this.prisma.user.findUnique({
        where: { email: identity.email },
      });
      if (concurrentEmailOwner) {
        throw new AppError(409, "account_already_exists", "This email is already linked to another account");
      }

      throw error;
    }
  }

  async refreshSession(refreshToken: string): Promise<AuthResult> {
    const tokenHash = hashRefreshToken(refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });
    const now = this.now();

    if (!session || session.revokedAt || session.expiresAt <= now) {
      throw new AppError(401, "invalid_refresh_token", "Refresh token is invalid or expired");
    }
    this.assertActive(session.user);

    const nextRefreshToken = createRefreshToken();
    const expiresAt = new Date(now.getTime() + this.config.refreshTokenTtlSeconds * 1000);
    const update = await this.prisma.userSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        refreshTokenHash: hashRefreshToken(nextRefreshToken),
        expiresAt,
      },
    });

    if (update.count !== 1) {
      throw new AppError(401, "invalid_refresh_token", "Refresh token is invalid or expired");
    }

    return {
      accessToken: createAccessToken(session.user, this.config),
      refreshToken: nextRefreshToken,
      user: this.toUserResponse(session.user),
    };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (!refreshToken) {
      return;
    }

    await this.prisma.userSession.updateMany({
      where: {
        refreshTokenHash: hashRefreshToken(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: this.now() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    const now = this.now();
    await this.prisma.$transaction([
      this.prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { authVersion: { increment: 1 } },
      }),
    ]);
  }

  private async verifyGoogleToken(idToken: string): Promise<GoogleIdentity> {
    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: this.config.googleClientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      const status = this.googleErrorStatus(error);
      if (
        (status !== undefined && status >= 500)
        || (status === undefined && error instanceof Error && error.name === "GaxiosError")
      ) {
        throw new AppError(503, "google_verification_unavailable", "Google token verification is temporarily unavailable");
      }
      throw new AppError(401, "invalid_google_token", "Google ID token is invalid or expired");
    }

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new AppError(401, "invalid_google_token", "Google ID token must contain a verified email");
    }

    return {
      subject: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name?.trim() || payload.email.split("@")[0],
      picture: payload.picture ?? null,
    };
  }

  private googleErrorStatus(error: unknown): number | undefined {
    if (typeof error !== "object" || error === null || !("response" in error)) {
      return undefined;
    }
    const response = error.response;
    if (typeof response !== "object" || response === null || !("status" in response)) {
      return undefined;
    }
    return typeof response.status === "number" ? response.status : undefined;
  }

  private assertActive(user: User): void {
    if (user.status !== "active") {
      throw new AppError(403, "account_inactive", "This account is inactive");
    }
  }

  private async createSession(
    user: User,
    sessionStore: SessionWriter = this.prisma,
  ): Promise<AuthResult> {
    const refreshToken = createRefreshToken();
    const now = this.now();

    await sessionStore.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: hashRefreshToken(refreshToken),
        expiresAt: new Date(now.getTime() + this.config.refreshTokenTtlSeconds * 1000),
      },
    });

    return {
      accessToken: createAccessToken(user, this.config),
      refreshToken,
      user: this.toUserResponse(user),
    };
  }

  private toUserResponse(user: User): UserResponse {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
    };
  }
}
