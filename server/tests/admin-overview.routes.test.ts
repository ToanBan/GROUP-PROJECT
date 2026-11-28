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

const adminUser = {
  id: "c9785d2f-874b-4e29-9a30-82b48c7c5648",
  fullName: "Admin User",
  email: "admin@example.com",
  avatar: null,
  authVersion: 0,
  role: "admin",
  status: "active",
};

function createTestApp() {
  const activity = {
    id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
    action: "status_changed",
    newValue: { status: "done" },
    createdAt: new Date("2026-11-25T10:00:00.000Z"),
    actorMember: { displayName: "Project Member" },
    task: {
      title: "Finish report",
      project: { name: "Course project" },
    },
  };
  const projectCounts = vi.fn(({ where }: { where: Record<string, unknown> }) =>
    Promise.resolve("endDate" in where ? 2 : 5),
  );
  const rawResults: unknown[][] = [
    [{ count: 3n }],
    [{ bucketIndex: 0, count: 2n }],
  ];
  const taskActivityFindMany = vi.fn().mockResolvedValue([activity]);
  const prisma = {
    user: {
      count: vi.fn().mockResolvedValue(12),
      findUnique: vi.fn().mockResolvedValue(adminUser),
      create: vi.fn(),
    },
    project: {
      count: projectCounts,
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    taskActivity: {
      findMany: taskActivityFindMany,
    },
    $queryRaw: vi.fn().mockImplementation(() => Promise.resolve(rawResults.shift() ?? [])),
  };
  const app = createApp({
    authService: {} as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config,
    taskCommentPublisher: { publish: vi.fn() } as unknown as TaskCommentPublisher,
  });

  return {
    app,
    prisma,
    projectCounts,
    taskActivityFindMany,
    accessToken: createAccessToken(adminUser, config),
  };
}

describe("admin overview route", () => {
  it("serves overview aggregates to admins and caps recent activity at 20", async () => {
    const { app, prisma, projectCounts, taskActivityFindMany, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/admin/overview?range=7d")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toContain("no-store");
    expect(response.body.range).toBe("7d");
    expect(response.body.metrics).toEqual({
      totalUsers: 12,
      activeProjects: 5,
      completedTasks: 3,
    });
    expect(response.body.alerts).toEqual({
      overdueProjects: 2,
    });
    expect(response.body.projectCreationSeries).toHaveLength(7);
    expect(response.body.projectCreationSeries[0].count).toBe(2);
    expect(response.body.recentActivity).toEqual([{
      id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
      actor: "Project Member",
      action: "hoàn thành công việc",
      subject: "Finish report",
      project: "Course project",
      createdAt: "2026-11-25T10:00:00.000Z",
    }]);
    expect(projectCounts).toHaveBeenCalledTimes(2);
    expect(taskActivityFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
    expect(prisma.user.count).toHaveBeenCalledOnce();
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it("defaults the period to 30 days and rejects unsupported ranges", async () => {
    const valid = createTestApp();
    const defaultRange = await request(valid.app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${valid.accessToken}`);
    expect(defaultRange.status).toBe(200);
    expect(defaultRange.body.range).toBe("30d");
    expect(defaultRange.body.projectCreationSeries).toHaveLength(5);

    const invalid = createTestApp();
    const invalidRange = await request(invalid.app)
      .get("/api/admin/overview?range=14d")
      .set("Authorization", `Bearer ${invalid.accessToken}`);
    expect(invalidRange.status).toBe(400);
    expect(invalid.prisma.user.count).not.toHaveBeenCalled();
  });
});
