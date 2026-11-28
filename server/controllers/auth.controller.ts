import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env";
import { AppError } from "../utils/errors";
import { AuthService } from "../services/auth.service";

const refreshCookieName = "refresh_token";
const refreshCookiePath = "/api/auth";

export function createAuthController(
  authService: AuthService,
  config: AppConfig,
) {
  const cookieOptions = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: refreshCookiePath,
  } as const;

  const setRefreshCookie = (response: Parameters<RequestHandler>[1], token: string) => {
    response.cookie(refreshCookieName, token, {
      ...cookieOptions,
      maxAge: config.refreshTokenTtlSeconds * 1000,
    });
  };

  const clearRefreshCookie = (response: Parameters<RequestHandler>[1]) => {
    response.clearCookie(refreshCookieName, cookieOptions);
  };

  return {
    google: (async (request, response) => {
      const result = await authService.loginWithGoogle(request.body.idToken);
      setRefreshCookie(response, result.refreshToken);
      response.status(200).json({ accessToken: result.accessToken, user: result.user });
    }) satisfies RequestHandler,

    refresh: (async (request, response) => {
      const token = request.cookies[refreshCookieName] as string | undefined;
      if (!token) {
        throw new AppError(401, "invalid_refresh_token", "Refresh token is required");
      }
      const result = await authService.refreshSession(token);
      setRefreshCookie(response, result.refreshToken);
      response.status(200).json({ accessToken: result.accessToken, user: result.user });
    }) satisfies RequestHandler,

    logout: (async (request, response) => {
      const token = request.cookies[refreshCookieName] as string | undefined;
      await authService.logout(token);
      clearRefreshCookie(response);
      response.status(204).end();
    }) satisfies RequestHandler,

    logoutAll: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }
      await authService.logoutAll(user.id);
      clearRefreshCookie(response);
      response.status(204).end();
    }) satisfies RequestHandler,

    me: ((request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }
      response.status(200).json({
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          avatar: user.avatar,
          role: user.role,
        },
      });
    }) satisfies RequestHandler,
  };
}
