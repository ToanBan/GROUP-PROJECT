import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import pino from "pino";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { AppConfig } from "./config/env";
import { AuthService } from "./services/auth.service";
import { AppError } from "./utils/errors";
import { createAuthRouter } from "./routers/auth.router";
import { createProjectRouter } from "./routers/project.router";
import { createAdminRouter } from "./routers/admin.router";
import type { TaskCommentPublisher } from "./models/task-comment";
import {
  createInvitationAcceptanceRouter,
  createProjectInvitationRouter,
} from "./routers/project-invitation.router";

const logger = pino();

type AppDependencies = {
  authService: AuthService;
  prisma: PrismaClient;
  config: AppConfig;
  taskCommentPublisher: TaskCommentPublisher;
};

export function createApp({ authService, prisma, config, taskCommentPublisher }: AppDependencies) {
  const app = express();
  app.disable("x-powered-by");
  // Hosts like Render sit behind one reverse proxy: trust it so req.ip (used by the
  // rate limiters) is the real client IP, not the proxy's shared one.
  if (config.nodeEnv === "production") app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({
    origin: config.clientOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }));
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());
  app.use("/api/auth", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  app.use("/api/projects", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  app.use("/api/admin", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  app.use("/api/project-invitations", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });
  app.use("/api/auth", createAuthRouter(authService, prisma, config));
  app.use("/api/admin", createAdminRouter(prisma, config));
  app.use("/api/projects", createProjectRouter(prisma, config, taskCommentPublisher));
  app.use("/api", createProjectInvitationRouter(prisma, config));
  app.use("/api/project-invitations", createInvitationAcceptanceRouter(prisma, config));

  app.use((_request, response) => {
    response.status(404).json({ error: { code: "not_found", message: "Route not found" } });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof AppError) {
      response.status(error.statusCode).json({
        error: { code: error.code, message: error.message },
      });
      return;
    }

    logger.error({
      errorName: error instanceof Error ? error.name : "UnknownError",
      ...(error instanceof Prisma.PrismaClientKnownRequestError
        ? { errorCode: error.code }
        : {}),
    }, "Unhandled request error");
    response.status(500).json({
      error: { code: "internal_error", message: "An unexpected error occurred" },
    });
  };
  app.use(errorHandler);

  return app;
}
