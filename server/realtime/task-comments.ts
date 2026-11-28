import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import type { TaskCommentEvent, TaskCommentPublisher } from "../models/task-comment";
import { AppError } from "../utils/errors";
import { TaskCommentService } from "../services/task-comment.service";
import { verifyAccessToken } from "../utils/tokens";
import pino from "pino";
import { z } from "zod";

const logger = pino();

const joinTaskSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid(),
}).strict();

type TaskSocket = Socket & {
  data: Socket["data"] & { userId?: string };
};

function taskRoom(projectId: string, taskId: string) {
  return `project:${projectId}:task:${taskId}`;
}

export function createTaskCommentRealtime(
  httpServer: HttpServer,
  prisma: PrismaClient,
  config: AppConfig,
): TaskCommentPublisher & { close(callback?: () => void): void } {
  const io = new Server(httpServer, {
    cors: {
      origin: config.clientOrigin,
      credentials: true,
      methods: ["GET", "POST"],
    },
    allowRequest: (request, callback) => {
      callback(null, request.headers.origin === config.clientOrigin);
    },
  });
  const taskCommentService = new TaskCommentService(prisma);

  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (typeof token !== "string" || !token) {
      next(Object.assign(new Error("unauthorized"), { data: { code: "unauthorized" } }));
      return;
    }

    let claims;
    try {
      claims = verifyAccessToken(token, config.jwtSecret);
    } catch {
      next(Object.assign(new Error("invalid_access_token"), {
        data: { code: "invalid_access_token" },
      }));
      return;
    }

    let user;
    try {
      user = await prisma.user.findUnique({
        where: { id: claims.sub },
        select: { id: true, authVersion: true, status: true },
      });
    } catch (error) {
      logger.error(
        { errorName: error instanceof Error ? error.name : "UnknownError" },
        "Unable to authenticate task comment socket",
      );
      next(Object.assign(new Error("internal_error"), { data: { code: "internal_error" } }));
      return;
    }
    if (!user || user.status !== "active" || user.authVersion !== claims.authVersion) {
      next(Object.assign(new Error("unauthorized"), { data: { code: "unauthorized" } }));
      return;
    }

    (socket as TaskSocket).data.userId = user.id;
    next();
  });

  io.on("connection", (socket) => {
    const taskSocket = socket as TaskSocket;
    taskSocket.on("task:join", async (payload: unknown) => {
      const parsed = joinTaskSchema.safeParse(payload);
      if (!parsed.success || !taskSocket.data.userId) {
        taskSocket.emit("task:join:error", { code: "invalid_request" });
        return;
      }

      const { projectId, taskId } = parsed.data;
      try {
        await taskCommentService.authorizeTaskAccess({
          projectId,
          taskId,
          userId: taskSocket.data.userId,
        });
      } catch (error) {
        if (error instanceof AppError) {
          taskSocket.emit("task:join:error", { code: error.code });
          return;
        }
        logger.error(
          { errorName: error instanceof Error ? error.name : "UnknownError" },
          "Unable to authorize task comment room",
        );
        taskSocket.emit("task:join:error", { code: "internal_error" });
        return;
      }

      for (const room of taskSocket.rooms) {
        if (room.startsWith("project:") && room.includes(":task:")) {
          await taskSocket.leave(room);
        }
      }
      await taskSocket.join(taskRoom(projectId, taskId));
      taskSocket.emit("task:joined", { projectId, taskId });
    });
  });

  return {
    publish(projectId: string, taskId: string, comment: TaskCommentEvent) {
      io.to(taskRoom(projectId, taskId)).emit("task:comment:created", comment);
    },
    close(callback) {
      io.close(callback);
    },
  };
}
