import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "@prisma/client";
import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/env";
import type { TaskCommentEvent } from "../models/task-comment";
import { createTaskCommentRealtime } from "../realtime/task-comments";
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
  authVersion: 0,
  status: "active",
};
const projectId = "bc3b2fd3-cc39-4e56-9cf9-94b0fac194ce";
const taskId = "ca6b7cd9-0c99-461f-b02e-3c83c096d26c";
const comment: TaskCommentEvent = {
  id: "dd366f96-ea90-48a5-b664-ad4b2f6f43ae",
  project_id: projectId,
  task_id: taskId,
  author_member_id: "a42382c0-9d65-48a5-9d19-4fc6c6532954",
  author: { display_name: "Project Leader" },
  content: "I will prepare the report.",
  created_at: "2026-12-01T10:00:00.000Z",
};

const sockets: Socket[] = [];

afterEach(() => {
  sockets.splice(0).forEach((socket) => socket.disconnect());
});

function createPrisma(isMember: boolean): PrismaClient {
  const transaction = {
    projectMember: {
      findFirst: vi.fn().mockResolvedValue(isMember
        ? { id: comment.author_member_id, displayName: "Project Leader" }
        : null),
    },
    task: {
      findFirst: vi.fn().mockResolvedValue({
        id: taskId,
        title: "Finish report",
        project: { name: "Course project" },
      }),
    },
  };
  return {
    user: { findUnique: vi.fn().mockResolvedValue(user) },
    $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) =>
      callback(transaction),
    ),
  } as unknown as PrismaClient;
}

async function openSocket(port: number) {
  const socket = io(`http://127.0.0.1:${port}`, {
    autoConnect: false,
    auth: { token: createAccessToken(user, config) },
    transports: ["websocket"],
    extraHeaders: { Origin: config.clientOrigin },
  });
  sockets.push(socket);
  const connected = new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  socket.connect();
  await connected;
  return socket;
}

describe("task comment realtime", () => {
  it("authenticates sockets, restricts task rooms to active members, and broadcasts comments", async () => {
    const httpServer = createServer((_request, response) => {
      response.writeHead(200).end("ok");
    });
    const activeMemberPrisma = createPrisma(true);
    const realtime = createTaskCommentRealtime(httpServer, activeMemberPrisma, config);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const address = httpServer.address() as AddressInfo;

    try {
      const healthResponse = await fetch(`http://127.0.0.1:${address.port}/health`);
      expect(healthResponse.status).toBe(200);
      expect(await healthResponse.text()).toBe("ok");

      const activeMember = await openSocket(address.port);
      const joined = new Promise<{ projectId: string; taskId: string }>((resolve) => {
        activeMember.once("task:joined", resolve);
      });
      activeMember.emit("task:join", { projectId, taskId });
      await expect(joined).resolves.toEqual({ projectId, taskId });

      const receivedComment = new Promise<TaskCommentEvent>((resolve) => {
        activeMember.once("task:comment:created", resolve);
      });
      realtime.publish(projectId, taskId, comment);
      await expect(receivedComment).resolves.toEqual(comment);
    } finally {
      await new Promise<void>((resolve) => realtime.close(resolve));
    }

    const nonMemberServer = createServer();
    const nonMemberRealtime = createTaskCommentRealtime(
      nonMemberServer,
      createPrisma(false),
      config,
    );
    await new Promise<void>((resolve) => nonMemberServer.listen(0, "127.0.0.1", resolve));
    const nonMemberAddress = nonMemberServer.address() as AddressInfo;

    try {
      const nonMember = await openSocket(nonMemberAddress.port);
      const joinError = new Promise<{ code: string }>((resolve) => {
        nonMember.once("task:join:error", resolve);
      });
      nonMember.emit("task:join", { projectId, taskId });
      await expect(joinError).resolves.toEqual({ code: "forbidden" });
    } finally {
      await new Promise<void>((resolve) => nonMemberRealtime.close(resolve));
    }
  });
});
