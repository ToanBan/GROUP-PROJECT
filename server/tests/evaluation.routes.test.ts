import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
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
  fullName: "Project Leader",
  email: "leader@example.com",
  avatar: null,
  authVersion: 0,
  status: "active",
};
const projectId = "bc3b2fd3-cc39-4e56-9cf9-94b0fac194ce";
const memberId = "a42382c0-9d65-48a5-9d19-4fc6c6532954";

/** Validation runs before the service; the service is stubbed to a known 409 so a valid body is recognisable. */
function createTestApp() {
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(user) },
    $transaction: vi.fn().mockRejectedValue(Object.assign(new Error("stub"), { statusCode: 409 })),
    project: { findUnique: vi.fn().mockResolvedValue(null) },
  };
  const app = createApp({
    authService: {} as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config,
    taskCommentPublisher: { publish: vi.fn() },
  });
  return { app, accessToken: createAccessToken(user, config), prisma };
}

const url = (path: string) => `/api/projects/${projectId}/evaluation${path}`;

describe("evaluation routes", () => {
  it("only uses methods allowed by the CORS policy (GET, POST, PATCH)", async () => {
    const { app } = createTestApp();
    const preflight = await request(app)
      .options(url("/ratings"))
      .set("Origin", config.clientOrigin)
      .set("Access-Control-Request-Method", "POST");
    const allowed = String(preflight.headers["access-control-allow-methods"]);
    for (const method of ["GET", "POST", "PATCH"]) expect(allowed).toContain(method);

    const { accessToken } = createTestApp();
    const put = await request(app)
      .put(url("/ratings"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ ratings: [] });
    expect(put.status).toBe(404);
  });

  it("requires authentication", async () => {
    const { app } = createTestApp();
    const response = await request(app).get(url(""));
    expect(response.status).toBe(401);
  });

  it("validates ratings", async () => {
    const { app, accessToken, prisma } = createTestApp();
    const send = (ratings: unknown) => request(app)
      .post(url("/ratings"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ ratings });

    expect((await send([{ ratee_member_id: memberId, stars: 6 }])).status).toBe(400);
    expect((await send([{ ratee_member_id: memberId, stars: 2.5 }])).status).toBe(400);
    expect((await send([{ ratee_member_id: "not-a-uuid", stars: 3 }])).status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();

    expect((await send([{ ratee_member_id: memberId, stars: 3 }])).status).not.toBe(400);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("accepts grades and scores with up to two decimals, including floating-point edge cases", async () => {
    const { app, accessToken, prisma } = createTestApp();
    const grade = (value: unknown) => request(app)
      .patch(url("/grade"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ group_grade: value });
    const finalize = (value: unknown) => request(app)
      .post(url("/finalize"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ scores: [{ member_id: memberId, final_score: value }] });

    expect((await grade(10.5)).status).toBe(400);
    expect((await grade(8.123)).status).toBe(400);
    expect((await finalize(-1)).status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();

    // 7.3 * 100 === 729.9999999999999 in JavaScript; it must still be accepted.
    expect((await grade(8.25)).status).not.toBe(400);
    expect((await finalize(7.3)).status).not.toBe(400);
    expect((await finalize(9.85)).status).not.toBe(400);
  });

  it("opens for 1–30 days or without a deadline", async () => {
    const { app, accessToken, prisma } = createTestApp();
    const open = (body: object) => request(app)
      .post(url("/open"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send(body);

    expect((await open({ closes_in_days: 0 })).status).toBe(400);
    expect((await open({ closes_in_days: 31 })).status).toBe(400);
    expect((await open({ closes_in_days: 2.5 })).status).toBe(400);
    expect((await open({ closes_on: "2026-11-30" })).status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();

    expect((await open({ closes_in_days: 7 })).status).not.toBe(400);
    expect((await open({ closes_in_days: null })).status).not.toBe(400);
    expect((await open({})).status).not.toBe(400);
  });

  it("exposes an unlock route for finalized scores", async () => {
    const { app, accessToken, prisma } = createTestApp();
    const response = await request(app)
      .post(url("/unlock"))
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(response.status).not.toBe(404);
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
