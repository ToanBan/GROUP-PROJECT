import type { PrismaClient } from "@prisma/client";
import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env";
import { AppError } from "../utils/errors";
import { verifyAccessToken } from "../utils/tokens";

export type AuthenticatedUser = {
  id: string;
  fullName: string;
  email: string | null;
  avatar: string | null;
  authVersion: number;
  role: string;
};

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export function createAuthMiddleware(
  prisma: PrismaClient,
  config: AppConfig,
): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.header("authorization");
    const match = authorization?.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      next(new AppError(401, "unauthorized", "A valid access token is required"));
      return;
    }

    let claims;
    try {
      claims = verifyAccessToken(match[1], config.jwtSecret);
    } catch {
      next(new AppError(401, "invalid_access_token", "Access token is invalid or expired"));
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        avatar: true,
        authVersion: true,
        role: true,
        status: true,
      },
    });

    if (!user || user.status !== "active" || user.authVersion !== claims.authVersion) {
      next(new AppError(401, "unauthorized", "Access token is no longer valid"));
      return;
    }

    request.authUser = user;
    next();
  };
}

export function createAdminAuthorizationMiddleware(): RequestHandler {
  return (request, _response, next) => {
    if (!request.authUser) {
      next(new AppError(401, "unauthorized", "A valid access token is required"));
      return;
    }

    if (request.authUser.role !== "admin") {
      next(new AppError(403, "forbidden", "Admin access is required"));
      return;
    }

    next();
  };
}

export function createSameOriginMiddleware(config: AppConfig): RequestHandler {
  return (request, _response, next) => {
    if (request.get("origin") !== config.clientOrigin) {
      next(new AppError(403, "invalid_origin", "Request origin is not allowed"));
      return;
    }
    next();
  };
}
