import { Prisma, type PrismaClient, type User } from "@prisma/client";
import type { OAuth2Client } from "google-auth-library";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
import { AuthService } from "../services/auth.service";
import { hashRefreshToken, verifyAccessToken } from "../utils/tokens";

const config: AppConfig = {
  nodeEnv: "test",
  port: 3001,
  googleClientId: "test-client-id",
  jwtSecret: "a-test-secret-that-is-at-least-32-characters",
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 604800,
  cookieSecure: false,
  cookieSameSite: "lax",
  clientOrigin: "http://localhost:5173",
};

const now = new Date("2026-01-01T00:00:00.000Z");
const user: User = {
  id: "c9785d2f-874b-4e29-9a30-82b48c7c5648",
  fullName: "Test User",
  email: "test@example.com",
  avatar: null,
  authVersion: 0,
  role: "user",
  status: "active",
  createdAt: now,
  updatedAt: now,
};

function createHarness() {
  const transaction = {
    user: { create: vi.fn().mockResolvedValue(user) },
    userProvider: { create: vi.fn().mockResolvedValue({}) },
    userSession: { create: vi.fn().mockResolvedValue({}) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  const prismaMock = {
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue(user),
    },
    userProvider: { findUnique: vi.fn().mockResolvedValue(null) },
    userSession: {
      create: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn().mockImplementation(async (operation: unknown) => {
      if (typeof operation === "function") {
        return operation(transaction);
      }
      return Promise.all(operation as Promise<unknown>[]);
    }),
  };
  const googleMock = {
    verifyIdToken: vi.fn().mockResolvedValue({
      getPayload: () => ({
        sub: "google-subject",
        email: "test@example.com",
        email_verified: true,
        name: "Test User",
        picture: "https://example.com/avatar.png",
      }),
    }),
  };
  const service = new AuthService(
    prismaMock as unknown as PrismaClient,
    googleMock as unknown as OAuth2Client,
    config,
    () => now,
  );

  return { service, prismaMock, googleMock, transaction };
}

describe("AuthService Google login", () => {
  it("creates a user, provider, and hashed refresh session in one transaction", async () => {
    const { service, prismaMock, googleMock, transaction } = createHarness();

    const result = await service.loginWithGoogle("verified-id-token");

    expect(googleMock.verifyIdToken).toHaveBeenCalledWith({
      idToken: "verified-id-token",
      audience: config.googleClientId,
    });
    expect(prismaMock.$transaction).toHaveBeenCalledOnce();
    expect(transaction.userProvider.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        provider: "google",
        providerUserId: "google-subject",
        userId: user.id,
      }),
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: user.id,
        action: "user.registered",
        entityType: "user",
        entityName: user.fullName,
      }),
    });
    const storedHash = transaction.userSession.create.mock.calls[0][0].data.refreshTokenHash;
    expect(storedHash).toBe(hashRefreshToken(result.refreshToken));
    expect(storedHash).not.toBe(result.refreshToken);
    expect(verifyAccessToken(result.accessToken, config.jwtSecret)).toMatchObject({
      sub: user.id,
      authVersion: user.authVersion,
    });
  });

  it("rejects unverified Google email claims", async () => {
    const { service, prismaMock, googleMock } = createHarness();
    googleMock.verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: "google-subject",
        email: "test@example.com",
        email_verified: false,
      }),
    });

    await expect(service.loginWithGoogle("id-token")).rejects.toMatchObject({
      statusCode: 401,
      code: "invalid_google_token",
    });
    expect(prismaMock.userProvider.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid signature", new Error("signature verification failed")],
    ["expired ID token", new Error("Token used too late")],
    ["wrong audience", new Error("Wrong recipient, payload audience mismatch")],
  ])("rejects a Google ID token with %s", async (_caseName, verificationError) => {
    const { service, googleMock } = createHarness();
    googleMock.verifyIdToken.mockRejectedValue(verificationError);

    await expect(service.loginWithGoogle("invalid-id-token")).rejects.toMatchObject({
      statusCode: 401,
      code: "invalid_google_token",
    });
  });

  it("does not automatically link a Google identity to an existing email", async () => {
    const { service, prismaMock } = createHarness();
    prismaMock.user.findUnique.mockResolvedValue(user);

    await expect(service.loginWithGoogle("id-token")).rejects.toMatchObject({
      statusCode: 409,
      code: "account_already_exists",
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("logs in an existing provider without creating a duplicate provider", async () => {
    const { service, prismaMock, transaction } = createHarness();
    prismaMock.userProvider.findUnique.mockResolvedValue({ user });

    await service.loginWithGoogle("id-token");

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.userProvider.findUnique).toHaveBeenCalledOnce();
    expect(transaction.userProvider.create).not.toHaveBeenCalled();
    expect(prismaMock.userSession.create).toHaveBeenCalledOnce();
  });

  it("rejects an inactive account", async () => {
    const { service, prismaMock } = createHarness();
    prismaMock.userProvider.findUnique.mockResolvedValue({
      user: { ...user, status: "inactive" },
    });

    await expect(service.loginWithGoogle("id-token")).rejects.toMatchObject({
      statusCode: 403,
      code: "account_inactive",
    });
  });

  it("recovers a concurrent first login after a provider uniqueness conflict", async () => {
    const { service, prismaMock } = createHarness();
    prismaMock.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "7.10.1",
      }),
    );
    prismaMock.userProvider.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user });

    const result = await service.loginWithGoogle("id-token");

    expect(result.user.id).toBe(user.id);
    expect(prismaMock.userSession.create).toHaveBeenCalledOnce();
  });

  it("does not create a session when the provider transaction fails", async () => {
    const { service, prismaMock, transaction } = createHarness();
    const failure = new Error("provider insert failed");
    transaction.userProvider.create.mockRejectedValue(failure);

    await expect(service.loginWithGoogle("id-token")).rejects.toBe(failure);
    expect(prismaMock.userSession.create).not.toHaveBeenCalled();
  });
});

describe("AuthService refresh sessions", () => {
  it("rotates the refresh token atomically and rejects a reused token", async () => {
    const { service, prismaMock } = createHarness();
    const oldToken = "old-refresh-token";
    prismaMock.userSession.findUnique.mockResolvedValue({
      id: "session-id",
      refreshTokenHash: hashRefreshToken(oldToken),
      expiresAt: new Date(now.getTime() + 60_000),
      revokedAt: null,
      user,
    });

    const result = await service.refreshSession(oldToken);

    expect(prismaMock.userSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: "session-id",
        refreshTokenHash: hashRefreshToken(oldToken),
      }),
    }));
    expect(prismaMock.userSession.updateMany.mock.calls[0][0].data.refreshTokenHash)
      .toBe(hashRefreshToken(result.refreshToken));
    prismaMock.userSession.findUnique.mockResolvedValue(null);
    await expect(service.refreshSession(oldToken)).rejects.toMatchObject({
      statusCode: 401,
      code: "invalid_refresh_token",
    });
  });

  it.each([
    ["expired", new Date(now.getTime() - 1), null],
    ["revoked", new Date(now.getTime() + 60_000), now],
  ])("rejects a %s refresh session", async (_caseName, expiresAt, revokedAt) => {
    const { service, prismaMock } = createHarness();
    prismaMock.userSession.findUnique.mockResolvedValue({
      id: "session-id",
      refreshTokenHash: hashRefreshToken("refresh-token"),
      expiresAt,
      revokedAt,
      user,
    });

    await expect(service.refreshSession("refresh-token")).rejects.toMatchObject({
      statusCode: 401,
      code: "invalid_refresh_token",
    });
    expect(prismaMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it("revokes the current session on logout", async () => {
    const { service, prismaMock } = createHarness();

    await service.logout("refresh-token");

    expect(prismaMock.userSession.updateMany).toHaveBeenCalledWith({
      where: {
        refreshTokenHash: hashRefreshToken("refresh-token"),
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
  });

  it("revokes all sessions and increments auth_version on logout-all", async () => {
    const { service, prismaMock } = createHarness();

    await service.logoutAll(user.id);

    expect(prismaMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { authVersion: { increment: 1 } },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledOnce();
  });
});
