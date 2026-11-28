import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
import jwt from "jsonwebtoken";
import { createApp } from "../app";
import type { AuthService } from "../services/auth.service";
import { createAccessToken } from "../utils/tokens";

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

const user = {
  id: "c9785d2f-874b-4e29-9a30-82b48c7c5648",
  fullName: "Test User",
  email: "test@example.com",
  avatar: null,
  authVersion: 2,
  role: "admin",
  status: "active",
};

function createTestApp() {
  const prisma = { user: { findUnique: vi.fn().mockResolvedValue(user) } };
  const authService = {} as AuthService;
  return {
    app: createApp({
      authService,
      prisma: prisma as unknown as PrismaClient,
      config,
      taskCommentPublisher: { publish: () => undefined },
    }),
    prisma,
  };
}

describe("access-token middleware", () => {
  it("checks authVersion against the current user record", async () => {
    const { app, prisma } = createTestApp();
    const accessToken = createAccessToken(user, config);

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: user.id },
    }));
  });

  it("rejects an access token after authVersion changes", async () => {
    const { app } = createTestApp();
    const staleToken = createAccessToken({ ...user, authVersion: 1 }, config);

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${staleToken}`);

    expect(response.status).toBe(401);
  });

  it("rejects expired access tokens", async () => {
    const { app } = createTestApp();
    const expiredToken = jwt.sign(
      { authVersion: user.authVersion },
      config.jwtSecret,
      { subject: user.id, expiresIn: -1, algorithm: "HS256" },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
  });

  it("rejects an inactive user even when the access token is valid", async () => {
    const { app, prisma } = createTestApp();
    prisma.user.findUnique.mockResolvedValue({ ...user, status: "inactive" });
    const accessToken = createAccessToken(user, config);

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(401);
  });
});
