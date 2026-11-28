import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import { createAdminController } from "../controllers/admin.controller";
import {
  createAdminAuthorizationMiddleware,
  createAuthMiddleware,
} from "../middlewares/auth.middleware";
import { AdminAuditLogService } from "../services/admin-audit-log.service";
import { AdminDirectoryService } from "../services/admin-directory.service";
import { AdminOverviewService } from "../services/admin-overview.service";

export function createAdminRouter(prisma: PrismaClient, config: AppConfig): Router {
  const router = Router();
  const controller = createAdminController(
    new AdminOverviewService(prisma),
    new AdminDirectoryService(prisma),
    new AdminAuditLogService(prisma),
  );
  const overviewLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "rate_limit_exceeded", message: "Too many overview requests" },
      });
    },
  });
  const listLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "rate_limit_exceeded", message: "Too many admin list requests" },
      });
    },
  });

  router.use(
    createAuthMiddleware(prisma, config),
    createAdminAuthorizationMiddleware(),
  );
  router.get("/overview", overviewLimiter, controller.overview);
  router.get("/users", listLimiter, controller.users);
  router.get("/projects", listLimiter, controller.projects);
  router.get("/audit-logs", listLimiter, controller.auditLogs);
  return router;
}
