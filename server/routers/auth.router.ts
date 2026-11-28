import { z } from "zod";
import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import { createAuthController } from "../controllers/auth.controller";
import { createAuthMiddleware, createSameOriginMiddleware } from "../middlewares/auth.middleware";
import { AuthService } from "../services/auth.service";
import { AppError } from "../utils/errors";

const googleLoginSchema = z.object({
  idToken: z.string().min(1).max(8192),
});

const validateGoogleLogin: RequestHandler = (request, _response, next) => {
  const result = googleLoginSchema.safeParse(request.body);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "A Google ID token is required"));
    return;
  }
  request.body = result.data;
  next();
};

export function createAuthRouter(
  authService: AuthService,
  prisma: PrismaClient,
  config: AppConfig,
): Router {
  const router = Router();
  const controller = createAuthController(authService, config);
  const requireAuth = createAuthMiddleware(prisma, config);
  const requireSameOrigin = createSameOriginMiddleware(config);

  const googleLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "rate_limit_exceeded", message: "Too many authentication attempts" },
      });
    },
  });
  const refreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "rate_limit_exceeded", message: "Too many authentication attempts" },
      });
    },
  });

  router.post("/google", requireSameOrigin, googleLimiter, validateGoogleLogin, controller.google);
  router.post("/refresh", requireSameOrigin, refreshLimiter, controller.refresh);
  router.post("/logout", requireSameOrigin, controller.logout);
  router.post("/logout-all", requireSameOrigin, requireAuth, controller.logoutAll);
  router.get("/me", requireAuth, controller.me);

  return router;
}
