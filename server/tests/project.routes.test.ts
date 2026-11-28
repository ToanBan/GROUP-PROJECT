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

type PptxZipEntry = {
  async(type: "string"): Promise<string>;
};
type PptxZipArchive = {
  files: Record<string, PptxZipEntry>;
};
type PptxZipLoader = {
  loadAsync(buffer: Buffer): Promise<PptxZipArchive>;
};
const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] })) as PptxZipLoader;
const { splitDescription } = require("../presentation/templates/core/slides/completed-tasks") as {
  splitDescription: (description: string, limit?: number) => string[];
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
const taskId = "ca6b7cd9-0c99-461f-b02e-3c83c096d26c";
const projectSummary = {
  id: projectId,
  name: "Course project",
  course: "Software Engineering",
  endDate: new Date("2026-12-15T00:00:00.000Z"),
  status: "active",
  members: [{
    id: memberId,
    userId: user.id,
    memberType: "registered",
    displayName: user.fullName,
    role: "leader",
    status: "active",
  }],
  tasks: [],
};

const taskSummary = {
  id: taskId,
  title: "Prepare report",
  description: null,
  status: "todo",
  priority: "medium",
  difficulty: "medium",
  dueAt: new Date("2026-12-10T00:00:00.000Z"),
  assigneeMemberId: memberId,
  assignee: { displayName: user.fullName },
};
const commentSummary = {
  id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
  projectId,
  taskId,
  authorMemberId: memberId,
  content: "I will prepare the report.",
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  authorMember: { displayName: user.fullName },
};
const presentationProject = {
  id: projectId,
  name: "Course project",
  course: "Software Engineering",
  description: "A completed project summary.",
  members: projectSummary.members,
  tasks: [{
    ...taskSummary,
    title: "Prepare report",
    description: "Write and review the final report.",
    status: "done",
    activities: [{
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      newValue: { status: "done" },
    }],
  }],
};

function createTestApp(isLeader = true, isMember = true, validAssignee = true, currentTaskStatus = "todo") {
  const transaction = {
    project: {
      create: vi.fn().mockResolvedValue({ id: projectId }),
      findUnique: vi.fn().mockResolvedValue({ id: projectId, name: "Course project" }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(projectSummary),
      update: vi.fn().mockResolvedValue({}),
    },
    projectMember: {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      findFirst: vi.fn(({ where }: { where: Record<string, unknown> }) => Promise.resolve(
        "userId" in where
          ? isMember ? { id: memberId, displayName: user.fullName, role: isLeader ? "leader" : "member" } : null
          : validAssignee ? { id: memberId } : null,
      )),
    },
    task: {
      create: vi.fn().mockImplementation(({
        data,
      }: {
        data: {
          title: string;
          description: string | null;
          priority: "low" | "medium" | "high";
          dueAt: Date | null;
          assigneeMemberId: string | null;
        };
      }) => Promise.resolve({
        ...taskSummary,
        title: data.title,
        description: data.description,
        priority: data.priority,
        dueAt: data.dueAt,
        assigneeMemberId: data.assigneeMemberId,
        assignee: data.assigneeMemberId ? { displayName: user.fullName } : null,
      })),
      findFirst: vi.fn().mockResolvedValue({
        ...taskSummary,
        status: currentTaskStatus,
        project: { name: "Course project" },
      }),
      update: vi.fn().mockImplementation(({
        data,
      }: {
        data: { status: string };
      }) => Promise.resolve({ ...taskSummary, ...data })),
    },
    taskActivity: {
      create: vi.fn().mockResolvedValue({}),
    },
    taskComment: {
      findMany: vi.fn().mockResolvedValue([commentSummary]),
      create: vi.fn().mockImplementation(({ data }: {
        data: { projectId: string; taskId: string; authorMemberId: string; content: string };
      }) => Promise.resolve({
        ...commentSummary,
        ...data,
      })),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      create: vi.fn(),
    },
    project: {
      findUnique: vi.fn().mockResolvedValue({ id: projectId }),
      findFirst: vi.fn().mockImplementation(() => Promise.resolve(isMember ? presentationProject : null)),
      findMany: vi.fn().mockResolvedValue([projectSummary]),
    },
    projectMember: {
      findFirst: vi.fn().mockResolvedValue(isLeader ? { id: "leader-member-id" } : null),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
        id: memberId,
        ...data,
      })),
    },
    $transaction: vi.fn(async (callback: (transactionClient: typeof transaction) => unknown) => callback(transaction)),
  };
  const publishTaskComment = vi.fn();
  const app = createApp({
    authService: {} as AuthService,
    prisma: prisma as unknown as PrismaClient,
    config,
    taskCommentPublisher: { publish: publishTaskComment },
  });
  const accessToken = createAccessToken(user, config);

  return { app, prisma, accessToken, transaction, publishTaskComment };
}

describe("project presentation routes", () => {
  it("splits long task descriptions across slides without losing text", () => {
    const description = "Task detail. ".repeat(200).trim();
    const chunks = splitDescription(description, 1000);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toBe(description);
  });

  it("lists available presentation templates for authenticated users", async () => {
    const { app, accessToken } = createTestApp();
    const response = await request(app)
      .get("/api/projects/presentation-templates")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.templates.map((template: { id: string }) => template.id)).toEqual([
      "modern-tech",
      "minimal-academic",
      "vibrant-creative",
    ]);
  });

  it.each(["modern-tech", "minimal-academic", "vibrant-creative"])(
    "exports a PPTX using the %s template for an active project member",
    async (templateId) => {
      const { app, accessToken, prisma } = createTestApp();
      const response = await request(app)
        .get(`/api/projects/${projectId}/presentation?template=${templateId}`)
        .set("Authorization", `Bearer ${accessToken}`)
        .buffer(true)
        .parse((stream, callback) => {
          const chunks: Buffer[] = [];
          stream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
          stream.on("end", () => callback(null, Buffer.concat(chunks)));
        });

      expect(response.status).toBe(200);
      expect(response.headers["content-type"]).toContain(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      );
      expect(response.headers["content-disposition"]).toContain("presentation-Course-project.pptx");
      expect(response.body.subarray(0, 2).toString()).toBe("PK");

      const archive = await JSZip.loadAsync(response.body);
      const slideXml = await Promise.all(
        Object.entries(archive.files)
          .filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
          .map(([, file]) => file.async("string")),
      );
      const deckText = slideXml.join("\n");
      // Full 10-slide deck, same as the sample decks in server/templates.
      expect(slideXml).toHaveLength(10);
      expect(deckText).toContain("A completed project summary.");
      expect(deckText).toContain("Prepare report");
      expect(deckText).toContain("Project Leader");
      expect(deckText).toContain("Hướng phát triển");
      // Progress slide carries native (editable) charts built from the task data.
      const charts = Object.keys(archive.files).filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name));
      expect(charts.length).toBeGreaterThan(0);
      expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: {
          id: projectId,
          members: { some: { userId: user.id, status: "active" } },
        },
      }));
    },
  );

  it("rejects unknown templates and users without active project membership", async () => {
    const invalidTemplate = createTestApp();
    const invalidTemplateResponse = await request(invalidTemplate.app)
      .get(`/api/projects/${projectId}/presentation?template=unknown`)
      .set("Authorization", `Bearer ${invalidTemplate.accessToken}`);
    const nonMember = createTestApp(true, false);
    const forbiddenResponse = await request(nonMember.app)
      .get(`/api/projects/${projectId}/presentation`)
      .set("Authorization", `Bearer ${nonMember.accessToken}`);

    expect(invalidTemplateResponse.status).toBe(400);
    expect(invalidTemplate.prisma.project.findFirst).not.toHaveBeenCalled();
    expect(forbiddenResponse.status).toBe(404);
  });
});

describe("projects routes", () => {
  it("returns only projects related to the authenticated user", async () => {
    const { app, prisma, accessToken } = createTestApp();

    const response = await request(app)
      .get("/api/projects")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.projects).toEqual([{
      id: projectId,
      name: "Course project",
      course: "Software Engineering",
      end_date: "2026-12-15",
      status: "active",
      evaluation_status: null,
      members: [{
        id: memberId,
        user_id: user.id,
        member_type: "registered",
        display_name: user.fullName,
        role: "leader",
        status: "active",
      }],
      tasks: [],
    }]);
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { members: { some: { userId: user.id, status: "active" } } },
    }));
  });

  it("creates a project with only the authenticated leader", async () => {
    const { app, prisma, accessToken, transaction } = createTestApp();

    const response = await request(app)
      .post("/api/projects")
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        name: "Course project",
        course: "Software Engineering",
        end_date: "2026-12-15",
      });

    expect(response.status).toBe(201);
    expect(response.body.project.id).toBe(projectId);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(transaction.projectMember.createMany).toHaveBeenCalledWith({
      data: [
        {
          projectId,
          userId: user.id,
          memberType: "registered",
          displayName: user.fullName,
          email: user.email,
          role: "leader",
          status: "active",
        },
      ],
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        actorUserId: user.id,
        action: "project.created",
        entityType: "project",
        entityName: "Course project",
      }),
    }));
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  describe("project deadline", () => {
    it("creates a project without a deadline", async () => {
      const { app, accessToken, transaction } = createTestApp();
      const response = await request(app)
        .post("/api/projects")
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ name: "Course project", course: "Software Engineering" });
      expect(response.status).toBe(201);
      expect(transaction.project.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ endDate: null }),
      }));
    });

    it("lets the leader set, change and clear the deadline", async () => {
      const { app, accessToken, transaction } = createTestApp();
      transaction.project.findUnique.mockResolvedValue({ id: projectId, name: "Course project", endDate: null });
      const set = await request(app)
        .patch(`/api/projects/${projectId}/deadline`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ end_date: "2026-12-20" });
      expect(set.status).toBe(200);
      expect(transaction.project.update).toHaveBeenCalledWith({
        where: { id: projectId },
        data: { endDate: new Date("2026-12-20T00:00:00.000Z") },
      });
      expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          action: "project.deadline_changed",
          metadata: { fromDeadline: null, toDeadline: "2026-12-20" },
        }),
      }));

      transaction.project.findUnique.mockResolvedValue({ id: projectId, name: "Course project", endDate: new Date("2026-12-20T00:00:00.000Z") });
      const clear = await request(app)
        .patch(`/api/projects/${projectId}/deadline`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ end_date: null });
      expect(clear.status).toBe(200);
      expect(transaction.project.update).toHaveBeenLastCalledWith({ where: { id: projectId }, data: { endDate: null } });
    });

    it("rejects deadline changes by members and invalid dates", async () => {
      const member = createTestApp(false);
      member.transaction.project.findUnique.mockResolvedValue({ id: projectId, name: "Course project", endDate: null });
      const byMember = await request(member.app)
        .patch(`/api/projects/${projectId}/deadline`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({ end_date: "2026-12-20" });
      expect(byMember.status).toBe(403);
      expect(member.transaction.project.update).not.toHaveBeenCalled();

      const invalid = createTestApp();
      const badDate = await request(invalid.app)
        .patch(`/api/projects/${projectId}/deadline`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${invalid.accessToken}`)
        .send({ end_date: "20/12/2026" });
      expect(badDate.status).toBe(400);
    });
  });

  it("rejects manual-member fields during project creation", async () => {
    const { app, prisma, accessToken } = createTestApp();

    const response = await request(app)
      .post("/api/projects")
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        name: "Course project",
        course: "Software Engineering",
        end_date: "2026-12-15",
        manual_members: ["Nguyen Van B"],
      });

    expect(response.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does not expose the former manual-member endpoint", async () => {
    const { app, accessToken } = createTestApp();
    const response = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ display_name: "Nguyen Van B" });

    expect(response.status).toBe(404);
  });

  it("validates invitation email addresses and acceptance tokens", async () => {
    const { app, accessToken, prisma } = createTestApp();
    const invalidEmail = await request(app)
      .post(`/api/projects/${projectId}/invitations`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ emails: ["not-an-email"] });
    const invalidToken = await request(app)
      .post("/api/project-invitations/accept")
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ token: "invalid" });
    const unavailableDelivery = await request(app)
      .post(`/api/projects/${projectId}/invitations`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ emails: ["member@example.com"] });

    expect(invalidEmail.status).toBe(400);
    expect(invalidToken.status).toBe(400);
    expect(unavailableDelivery.status).toBe(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("create project task route", () => {
  it("creates a task, assigns its creator, and records the creation activity", async () => {
    const { app, accessToken, transaction } = createTestApp();

    const response = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        title: "  Prepare report  ",
        assignee_member_id: memberId,
        due_at: "2026-12-10",
      });

    expect(response.status).toBe(201);
    expect(response.body.task).toEqual({
      id: taskId,
      title: "Prepare report",
      description: null,
      status: "todo",
      priority: "medium",
      difficulty: "medium",
      due_at: "2026-12-10T00:00:00.000Z",
      assignee_member_id: memberId,
      assignee: { display_name: user.fullName },
    });
    expect(transaction.task.create).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        projectId,
        createdByMemberId: memberId,
        title: "Prepare report",
        description: null,
        assigneeMemberId: memberId,
        dueAt: new Date("2026-12-10T00:00:00.000Z"),
        status: "todo",
        priority: "medium",
        difficulty: "medium",
      },
    }));
    expect(transaction.taskActivity.create).toHaveBeenCalledWith({
      data: {
        projectId,
        taskId,
        actorMemberId: memberId,
        subjectMemberId: memberId,
        action: "created",
        newValue: {
          title: "Prepare report",
          description: null,
          priority: "medium",
          difficulty: "medium",
          assignee_member_id: memberId,
          due_at: "2026-12-10T00:00:00.000Z",
        },
      },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        actorUserId: user.id,
        action: "task.created",
        entityType: "task",
        entityName: "Prepare report",
      }),
    }));
  });

  describe("task comment routes", () => {
    it("lists persisted comments for an active project member", async () => {
      const { app, accessToken, transaction } = createTestApp();
      const response = await request(app)
        .get(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.comments).toEqual([{
        id: commentSummary.id,
        project_id: projectId,
        task_id: taskId,
        author_member_id: memberId,
        author: { display_name: user.fullName },
        content: commentSummary.content,
        created_at: commentSummary.createdAt.toISOString(),
      }]);
      expect(transaction.taskComment.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { projectId, taskId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }));
    });

    it("persists the authenticated member as author before publishing the comment", async () => {
      const { app, accessToken, transaction, publishTaskComment } = createTestApp();
      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ content: "  I will prepare the report.  " });

      expect(response.status).toBe(201);
      expect(transaction.taskComment.create).toHaveBeenCalledWith(expect.objectContaining({
        data: { projectId, taskId, authorMemberId: memberId, content: "I will prepare the report." },
      }));
      expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          action: "task.comment.created",
          entityType: "task_comment",
          entityName: "Prepare report",
          metadata: { taskId },
        }),
      }));
      expect(transaction.auditLog.create.mock.calls[0][0].data).not.toHaveProperty("content");
      expect(publishTaskComment).toHaveBeenCalledWith(projectId, taskId, {
        id: commentSummary.id,
        project_id: projectId,
        task_id: taskId,
        author_member_id: memberId,
        author: { display_name: user.fullName },
        content: commentSummary.content,
        created_at: commentSummary.createdAt.toISOString(),
      });
    });

    it("does not publish a comment when persistence fails", async () => {
      const { app, accessToken, prisma, publishTaskComment } = createTestApp();
      vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("Database unavailable"));

      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ content: "This must not be broadcast." });

      expect(response.status).toBe(500);
      expect(publishTaskComment).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated, non-member, and invalid comment requests", async () => {
      const unauthenticated = createTestApp();
      const unauthorizedResponse = await request(unauthenticated.app)
        .get(`/api/projects/${projectId}/tasks/${taskId}/comments`);
      const nonMember = createTestApp(true, false);
      const forbiddenResponse = await request(nonMember.app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${nonMember.accessToken}`)
        .send({ content: "Not a member" });
      const invalid = createTestApp();
      const invalidResponse = await request(invalid.app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${invalid.accessToken}`)
        .send({ content: "   ", extra: true });
      const tooLong = createTestApp();
      const tooLongResponse = await request(tooLong.app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${tooLong.accessToken}`)
        .send({ content: "a".repeat(5001) });
      const missingTask = createTestApp();
      missingTask.transaction.task.findFirst.mockResolvedValueOnce(null);
      const missingTaskResponse = await request(missingTask.app)
        .get(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set("Authorization", `Bearer ${missingTask.accessToken}`);

      expect(unauthorizedResponse.status).toBe(401);
      expect(forbiddenResponse.status).toBe(403);
      expect(nonMember.transaction.taskComment.create).not.toHaveBeenCalled();
      expect(invalidResponse.status).toBe(400);
      expect(invalid.transaction.taskComment.create).not.toHaveBeenCalled();
      expect(invalid.publishTaskComment).not.toHaveBeenCalled();
      expect(tooLongResponse.status).toBe(400);
      expect(tooLong.transaction.taskComment.create).not.toHaveBeenCalled();
      expect(missingTaskResponse.status).toBe(404);
    });
  });

  it("persists an optional description and the requested priority", async () => {
    const { app, accessToken, transaction } = createTestApp();

    const response = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        title: "Design login flow",
        description: "  Include accessibility criteria.  ",
        priority: "high",
      });

    expect(response.status).toBe(201);
    expect(response.body.task).toMatchObject({
      title: "Design login flow",
      description: "Include accessibility criteria.",
      priority: "high",
      assignee_member_id: null,
    });
    expect(transaction.task.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        title: "Design login flow",
        description: "Include accessibility criteria.",
        priority: "high",
      }),
    }));
    expect(transaction.taskActivity.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        newValue: expect.objectContaining({
          description: "Include accessibility criteria.",
          priority: "high",
        }),
      }),
    }));
  });

  describe("update project task status route", () => {
    it("updates the status and records actor and subject activity", async () => {
      const { app, accessToken, transaction } = createTestApp();

      const response = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ status: "done" });

      expect(response.status).toBe(200);
      expect(response.body.task.status).toBe("done");
      expect(transaction.task.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: taskId },
        data: { status: "done" },
      }));
      expect(transaction.taskActivity.create).toHaveBeenCalledWith({
        data: {
          projectId,
          taskId,
          actorMemberId: memberId,
          subjectMemberId: memberId,
          action: "status_changed",
          oldValue: { status: "todo" },
          newValue: { status: "done" },
        },
      });
      expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          action: "task.status_changed",
          metadata: { fromStatus: "todo", toStatus: "done" },
        }),
      }));
    });

    it("does not write an activity when the task is already in the requested status", async () => {
      const { app, accessToken, transaction } = createTestApp();

      const response = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ status: "todo" });

      expect(response.status).toBe(200);
      expect(response.body.task.status).toBe("todo");
      expect(transaction.task.update).not.toHaveBeenCalled();
      expect(transaction.taskActivity.create).not.toHaveBeenCalled();
      expect(transaction.auditLog.create).not.toHaveBeenCalled();
    });

    it("lets only the leader approve a task as done", async () => {
      const member = createTestApp(false);
      const approve = await request(member.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({ status: "done" });
      expect(approve.status).toBe(403);
      expect(approve.body.error.code).toBe("leader_approval_required");
      expect(member.transaction.task.update).not.toHaveBeenCalled();

      const submitForReview = await request(member.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({ status: "review" });
      expect(submitForReview.status).toBe(200);
      expect(submitForReview.body.task.status).toBe("review");
    });

    it("does not let a member reopen a completed task", async () => {
      const member = createTestApp(false, true, true, "done");
      const response = await request(member.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({ status: "in_progress" });
      expect(response.status).toBe(403);
      expect(member.transaction.task.update).not.toHaveBeenCalled();
    });

    it("rejects non-members and invalid task status input", async () => {
      const nonMember = createTestApp(true, false);
      const forbiddenResponse = await request(nonMember.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${nonMember.accessToken}`)
        .send({ status: "done" });

      const invalidStatus = createTestApp();
      const invalidStatusResponse = await request(invalidStatus.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${invalidStatus.accessToken}`)
        .send({ status: "not-a-status" });

      expect(forbiddenResponse.status).toBe(403);
      expect(nonMember.transaction.task.update).not.toHaveBeenCalled();
      expect(invalidStatusResponse.status).toBe(400);
      expect(invalidStatus.transaction.task.update).not.toHaveBeenCalled();
    });
  });

  describe("task difficulty", () => {
    it("stores the chosen difficulty on creation", async () => {
      const { app, accessToken, transaction } = createTestApp();
      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ title: "Run ads", difficulty: "very_hard" });
      expect(response.status).toBe(201);
      expect(transaction.task.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ difficulty: "very_hard" }),
      }));
    });

    it("rejects unknown difficulty values", async () => {
      const { app, accessToken } = createTestApp();
      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ title: "Run ads", difficulty: "impossible" });
      expect(response.status).toBe(400);
    });

    it("lets the leader change difficulty and records it", async () => {
      const { app, accessToken, transaction } = createTestApp();
      const response = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/difficulty`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ difficulty: "hard" });
      expect(response.status).toBe(200);
      expect(response.body.task.difficulty).toBe("hard");
      expect(transaction.taskActivity.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          action: "difficulty_changed",
          oldValue: { difficulty: "medium" },
          newValue: { difficulty: "hard" },
        }),
      }));
      expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ action: "task.difficulty_changed" }),
      }));
    });

    it("rejects difficulty changes by members and on completed tasks", async () => {
      const member = createTestApp(false);
      const byMember = await request(member.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/difficulty`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({ difficulty: "very_hard" });
      expect(byMember.status).toBe(403);

      const completed = createTestApp(true, true, true, "done");
      const onDoneTask = await request(completed.app)
        .patch(`/api/projects/${projectId}/tasks/${taskId}/difficulty`)
        .set("Origin", config.clientOrigin)
        .set("Authorization", `Bearer ${completed.accessToken}`)
        .send({ difficulty: "very_hard" });
      expect(onDoneTask.status).toBe(409);
      expect(completed.transaction.task.update).not.toHaveBeenCalled();
    });
  });

  it("rejects non-members and assignees outside the active project membership", async () => {
    const nonMember = createTestApp(true, false);
    const forbiddenResponse = await request(nonMember.app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${nonMember.accessToken}`)
      .send({ title: "Prepare report", assignee_member_id: memberId, due_at: null });

    const invalidAssignee = createTestApp(true, true, false);
    const invalidAssigneeResponse = await request(invalidAssignee.app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${invalidAssignee.accessToken}`)
      .send({ title: "Prepare report", assignee_member_id: memberId, due_at: null });

    expect(forbiddenResponse.status).toBe(403);
    expect(nonMember.transaction.task.create).not.toHaveBeenCalled();
    expect(invalidAssigneeResponse.status).toBe(400);
    expect(invalidAssignee.transaction.task.create).not.toHaveBeenCalled();
  });

  it("allows an unassigned task without a due date", async () => {
    const { app, accessToken, transaction } = createTestApp();

    const response = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ title: "Independent task" });

    expect(response.status).toBe(201);
    expect(response.body.task).toMatchObject({
      title: "Independent task",
      due_at: null,
      assignee_member_id: null,
      assignee: null,
    });
    expect(transaction.task.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        assigneeMemberId: null,
        dueAt: null,
      }),
    }));
    expect(transaction.taskActivity.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        subjectMemberId: null,
        newValue: expect.objectContaining({ due_at: null }),
      }),
    }));
  });

  it("requires authentication and validates task input", async () => {
    const { app, prisma, accessToken, transaction } = createTestApp();
    const unauthenticatedResponse = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .send({ title: "Prepare report" });
    const invalidInputResponse = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ title: "   ", due_at: "not-a-date", unexpected: true });
    const invalidPriorityResponse = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set("Origin", config.clientOrigin)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ title: "Prepare report", priority: "urgent" });

    expect(unauthenticatedResponse.status).toBe(401);
    expect(invalidInputResponse.status).toBe(400);
    expect(invalidPriorityResponse.status).toBe(400);
    expect(transaction.task.create).not.toHaveBeenCalled();
    expect(prisma.project.findUnique).not.toHaveBeenCalled();
  });
});
