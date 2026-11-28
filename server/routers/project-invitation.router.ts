import { z } from "zod";
import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import { hasEmailTransport } from "../utils/email-transport";
import { createProjectInvitationController } from "../controllers/project-invitation.controller";
import { createAuthMiddleware, createSameOriginMiddleware } from "../middlewares/auth.middleware";
import { ProjectInvitationService } from "../services/project-invitation.service";
import { AppError } from "../utils/errors";

const projectParamsSchema = z.object({
  projectId: z.string().uuid(),
});

const invitationParamsSchema = z.object({
  projectId: z.string().uuid(),
  invitationId: z.string().uuid(),
});

const createInvitationsSchema = z.object({
  emails: z.array(z.string().trim().email().max(254)).min(1).max(50),
}).strict();

const acceptInvitationSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();

const validateProjectParams: RequestHandler = (request, _response, next) => {
  const result = projectParamsSchema.safeParse(request.params);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "A valid project ID is required"));
    return;
  }
  next();
};

const validateInvitationParams: RequestHandler = (request, _response, next) => {
  const result = invitationParamsSchema.safeParse(request.params);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "Valid project and invitation IDs are required"));
    return;
  }
  next();
};

const validateCreateInvitations: RequestHandler = (request, _response, next) => {
  const result = createInvitationsSchema.safeParse(request.body);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "One to 50 valid email addresses are required"));
    return;
  }
  request.body = { emails: result.data.emails.map((email) => email.toLowerCase()) };
  next();
};

const validateAcceptInvitation: RequestHandler = (request, _response, next) => {
  const result = acceptInvitationSchema.safeParse(request.body);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "A valid invitation token is required"));
    return;
  }
  request.body = result.data;
  next();
};

function requireEmailDeliveryConfiguration(config: AppConfig): RequestHandler {
  return (_request, _response, next) => {
    if (
      !config.rabbitMqUrl
      || !hasEmailTransport(config)
      || !config.invitationTokenEncryptionKey
    ) {
      next(new AppError(
        503,
        "invitation_delivery_unavailable",
        "Invitation email delivery is not configured",
      ));
      return;
    }
    next();
  };
}

function createInvitationLimiter(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "rate_limit_exceeded", message: "Too many invitation requests" },
      });
    },
  });
}

export function createProjectInvitationRouter(prisma: PrismaClient, config: AppConfig): Router {
  const router = Router();
  const controller = createProjectInvitationController(
    new ProjectInvitationService(prisma, config.invitationTokenEncryptionKey),
  );
  const requireAuth = createAuthMiddleware(prisma, config);
  const requireSameOrigin = createSameOriginMiddleware(config);
  const requireEmailDelivery = requireEmailDeliveryConfiguration(config);
  const createLimiter = createInvitationLimiter(10);
  const resendLimiter = createInvitationLimiter(5);

  router.get(
    "/projects/:projectId/invitations",
    requireAuth,
    validateProjectParams,
    controller.list,
  );
  router.post(
    "/projects/:projectId/invitations",
    requireSameOrigin,
    requireAuth,
    createLimiter,
    validateProjectParams,
    validateCreateInvitations,
    requireEmailDelivery,
    controller.create,
  );
  router.post(
    "/projects/:projectId/invitations/:invitationId/revoke",
    requireSameOrigin,
    requireAuth,
    validateInvitationParams,
    controller.revoke,
  );
  router.post(
    "/projects/:projectId/invitations/:invitationId/resend",
    requireSameOrigin,
    requireAuth,
    resendLimiter,
    validateInvitationParams,
    requireEmailDelivery,
    controller.resend,
  );

  return router;
}

export function createInvitationAcceptanceRouter(prisma: PrismaClient, config: AppConfig): Router {
  const router = Router();
  const controller = createProjectInvitationController(
    new ProjectInvitationService(prisma, config.invitationTokenEncryptionKey),
  );

  router.post(
    "/accept",
    createSameOriginMiddleware(config),
    createAuthMiddleware(prisma, config),
    createInvitationLimiter(10),
    validateAcceptInvitation,
    controller.accept,
  );
  return router;
}
