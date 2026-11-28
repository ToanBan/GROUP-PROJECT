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
  const user = {
    id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
    fullName: "Project Member",
    email: "member@example.com",
    status: "active",
    createdAt: new Date("2026-08-01T10:00:00.000Z"),
  };
  const project = {
    id: "8aa8a22a-4066-4e51-9bcb-50ff0ce10524",
    name: "Course project",
    course: "Software engineering",
    status: "active",
    endDate: new Date("2026-12-01T00:00:00.000Z"),
    members: [{ displayName: "Project Member" }],
    _count: { members: 4, tasks: 4 },
  };
  const prisma = {
    user: {
      count: vi.fn().mockResolvedValue(41),
      findUnique: vi.fn().mockResolvedValue(adminUser),
      findMany: vi.fn().mockResolvedValue([user]),
    },
    project: {
      count: vi.fn()
        .mockResolvedValueOnce(21)
        .mockResolvedValueOnce(25)
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(5),
      findMany: vi.fn().mockResolvedValue([project]),
    },
    task: {
      groupBy: vi.fn().mockResolvedValue([{
        projectId: project.id,
        _count: { _all: 2 },
      }]),
    },
    taskActivity: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  const app = createApp({
    authService: {} as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config,
    taskCommentPublisher: { publish: vi.fn() } as unknown as TaskCommentPublisher,
  });

  return { app, prisma, accessToken: createAccessToken(adminUser, config) };
}

describe("admin directory routes", () => {
  it("lists users for admins with the fixed page size and database fields", async () => {
    const { app, prisma, accessToken } = createTestApp();
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{
      userId: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
      count: 3n,
    }]);

    const response = await request(app)
      .get("/api/admin/users?page=2&search=member&status=active")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toContain("no-store");
    expect(response.body).toEqual({
      users: [{
        id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
        name: "Project Member",
        email: "member@example.com",
        status: "active",
        projectCount: 3,
        joinedAt: "2026-08-01T10:00:00.000Z",
      }],
      pagination: { page: 2, pageSize: 20, total: 41, totalPages: 3 },
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 20,
      take: 20,
    }));
    expect(prisma.user.count).toHaveBeenCalledOnce();
  });

  it("filters non-active users without inventing account roles", async () => {
    const { app, prisma, accessToken } = createTestApp();
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([]);

    const response = await request(app)
      .get("/api/admin/users?status=inactive")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { AND: [{ status: { not: "active" } }] },
    });
  });

  it("lists projects publicly with derived progress and status counts", async () => {
    const { app, prisma, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/admin/projects?page=2&search=course&status=active")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      projects: [{
        id: "8aa8a22a-4066-4e51-9bcb-50ff0ce10524",
        name: "Course project",
        course: "Software engineering",
        leader: "Project Member",
        memberCount: 4,
        progress: 50,
        deadline: "2026-12-01",
        status: "active",
      }],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
      counts: { all: 25, active: 20, overdue: 5 },
    });
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 20,
      take: 20,
    }));
    expect(prisma.task.groupBy).toHaveBeenCalledOnce();
    expect(prisma.project.count).toHaveBeenCalledTimes(4);
  });

  it("supports progress sorting with a database-paginated result", async () => {
    const { app, prisma, accessToken } = createTestApp();
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{
      id: "8aa8a22a-4066-4e51-9bcb-50ff0ce10524",
    }]);

    const response = await request(app)
      .get("/api/admin/projects?sort=progress")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
    expect(prisma.project.findMany).toHaveBeenCalledOnce();
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          expect.objectContaining({
            id: { in: ["8aa8a22a-4066-4e51-9bcb-50ff0ce10524"] },
          }),
        ]),
      }),
    }));
  });

  it("marks past-due active projects and projects without tasks as zero progress", async () => {
    const { app, prisma, accessToken } = createTestApp();
    prisma.project.findMany.mockResolvedValueOnce([{
      id: "8aa8a22a-4066-4e51-9bcb-50ff0ce10524",
      name: "Past project",
      course: "Software engineering",
      status: "active",
      endDate: new Date("2000-01-01T00:00:00.000Z"),
      members: [],
      _count: { members: 0, tasks: 0 },
    }]);
    prisma.task.groupBy.mockResolvedValueOnce([]);

    const response = await request(app)
      .get("/api/admin/projects")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.projects[0]).toMatchObject({
      leader: "—",
      progress: 0,
      status: "overdue",
    });
  });

  it("rejects unsupported filters before querying the database", async () => {
    const { app, prisma, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/admin/users?page=0&role=student")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.count).not.toHaveBeenCalled();
  });
});
