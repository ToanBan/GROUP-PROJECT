import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
import { createAccessToken } from "../utils/tokens";
import { createApp } from "../app";
import type { AuthService } from "../services/auth.service";
import type { TaskCommentPublisher } from "../models/task-comment";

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

const authUserId = "c9785d2f-874b-4e29-9a30-82b48c7c5648";

function createTestApp(role: "user" | "admin" = "admin") {
  const authUser = {
    id: authUserId,
    fullName: "Test User",
    email: "test@example.com",
    avatar: null,
    authVersion: 0,
    role,
    status: "active",
  };
  const auditLog = {
    id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
    actorUserId: "7b0fd317-1868-4ed8-b728-4c54f204c519",
    actorType: "user",
    actorName: "Project Member",
    action: "task.status_changed",
    entityType: "task",
    entityId: "667683e1-0c1a-49ad-8148-90587c3d1304",
    entityName: "Finish report",
    projectName: "Course project",
    metadata: { fromStatus: "todo", toStatus: "done" },
    createdAt: new Date("2026-11-25T10:00:00.000Z"),
  };
  const count = vi.fn().mockResolvedValue(21);
  const findMany = vi.fn().mockResolvedValue([auditLog]);
  const prisma = {
    user: {
      count: vi.fn(),
      findUnique: vi.fn().mockResolvedValue(authUser),
      create: vi.fn(),
    },
    project: {
      count: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    auditLog: { count, findMany },
  };
  const app = createApp({
    authService: {} as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config,
    taskCommentPublisher: { publish: vi.fn() } as unknown as TaskCommentPublisher,
  });
  return {
    app,
    count,
    findMany,
    accessToken: createAccessToken(authUser, config),
  };
}

describe("admin audit log route", () => {
  it("filters by action and search for admins with fixed 20-row pagination", async () => {
    const { app, count, findMany, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/admin/audit-logs?page=2&search=report&action=task.status_changed")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toContain("no-store");
    expect(response.body.logs).toEqual([{
      id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
      actorUserId: "7b0fd317-1868-4ed8-b728-4c54f204c519",
      actorType: "user",
      actorName: "Project Member",
      action: "task.status_changed",
      entityType: "task",
      entityId: "667683e1-0c1a-49ad-8148-90587c3d1304",
      entityName: "Finish report",
      projectName: "Course project",
      details: { fromStatus: "todo", toStatus: "done" },
      createdAt: "2026-11-25T10:00:00.000Z",
    }]);
    expect(response.body.pagination).toEqual({
      page: 2,
      pageSize: 20,
      total: 21,
      totalPages: 2,
    });
    const expectedWhere = {
      AND: [
        { action: "task.status_changed" },
        {
          OR: [
            { action: { contains: "report", mode: "insensitive" } },
            { actorName: { contains: "report", mode: "insensitive" } },
            { entityName: { contains: "report", mode: "insensitive" } },
            { projectName: { contains: "report", mode: "insensitive" } },
          ],
        },
      ],
    };
    expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expectedWhere,
      skip: 20,
      take: 20,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }));
  });

  it("rejects unsupported filters before querying audit data", async () => {
    const { app, count, findMany, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/admin/audit-logs?action=unknown")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
    expect(count).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it.each([
    "/api/admin/overview",
    "/api/admin/users",
    "/api/admin/projects",
    "/api/admin/audit-logs",
  ])("blocks unauthenticated and non-admin access to %s", async (path) => {
    const anonymous = createTestApp();
    const unauthorized = await request(anonymous.app).get(path);
    expect(unauthorized.status).toBe(401);

    const regularUser = createTestApp("user");
    const forbidden = await request(regularUser.app)
      .get(path)
      .set("Authorization", `Bearer ${regularUser.accessToken}`);
    expect(forbidden.status).toBe(403);
    expect(regularUser.count).not.toHaveBeenCalled();
    expect(regularUser.findMany).not.toHaveBeenCalled();
  });
});
