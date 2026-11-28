import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
import { createApp } from "../app";
import type { AuthService } from "../services/auth.service";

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

function createTestApp(appConfig: AppConfig = config) {
  const authService = {
    loginWithGoogle: vi.fn().mockResolvedValue({
      accessToken: "access-token",
      refreshToken: "refresh-token-never-in-json",
      user: {
        id: "user-id",
        fullName: "Test User",
        email: "test@example.com",
        avatar: null,
        role: "user",
      },
    }),
    refreshSession: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
  };
  const prisma = {
    user: { findUnique: vi.fn() },
  };
  const app = createApp({
    authService: authService as unknown as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config: appConfig,
    taskCommentPublisher: { publish: () => undefined },
  });
  return { app, authService };
}

describe("authentication routes", () => {
  it("sets the refresh token only as an HttpOnly cookie", async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post("/api/auth/google")
      .set("Origin", config.clientOrigin)
      .send({ idToken: "verified-id-token" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      accessToken: "access-token",
      user: {
        id: "user-id",
        fullName: "Test User",
        email: "test@example.com",
        avatar: null,
        role: "user",
      },
    });
    expect(response.body).not.toHaveProperty("refreshToken");
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(response.headers["set-cookie"][0]).toContain("SameSite=Lax");
    expect(response.headers["set-cookie"][0]).toContain("Path=/api/auth");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("rejects cookie-mutating authentication requests from other origins", async () => {
    const { app, authService } = createTestApp();

    const response = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", "http://attacker.example");

    expect(response.status).toBe(403);
    expect(authService.refreshSession).not.toHaveBeenCalled();
  });

  it("rejects a missing Google ID token", async () => {
    const { app, authService } = createTestApp();

    const response = await request(app)
      .post("/api/auth/google")
      .set("Origin", config.clientOrigin)
      .send({});

    expect(response.status).toBe(400);
    expect(authService.loginWithGoogle).not.toHaveBeenCalled();
  });

  it("revokes the current session and clears its refresh cookie on logout", async () => {
    const { app, authService } = createTestApp();

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", config.clientOrigin)
      .set("Cookie", "refresh_token=current-refresh-token");

    expect(response.status).toBe(204);
    expect(authService.logout).toHaveBeenCalledWith("current-refresh-token");
    expect(response.headers["set-cookie"][0]).toContain("refresh_token=;");
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(response.headers["set-cookie"][0]).toContain("Path=/api/auth");
  });

  it("uses Secure cookies for cross-site production deployments", async () => {
    const productionConfig: AppConfig = {
      ...config,
      nodeEnv: "production",
      cookieSecure: true,
      cookieSameSite: "none",
    };
    const { app } = createTestApp(productionConfig);

    const response = await request(app)
      .post("/api/auth/google")
      .set("Origin", productionConfig.clientOrigin)
      .send({ idToken: "verified-id-token" });

    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"][0]).toContain("Secure");
    expect(response.headers["set-cookie"][0]).toContain("SameSite=None");
  });
});
