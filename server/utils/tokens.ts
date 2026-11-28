import { createHash, randomBytes } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import type { AppConfig } from "../config/env";

export type AccessTokenClaims = JwtPayload & {
  sub: string;
  authVersion: number;
};

export function createAccessToken(user: { id: string; authVersion: number }, config: AppConfig): string {
  return jwt.sign(
    { authVersion: user.authVersion },
    config.jwtSecret,
    { subject: user.id, expiresIn: config.accessTokenTtlSeconds, algorithm: "HS256" },
  );
}

export function verifyAccessToken(token: string, secret: string): AccessTokenClaims {
  const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  if (
    typeof payload === "string"
    || typeof payload.sub !== "string"
    || typeof payload.authVersion !== "number"
  ) {
    throw new Error("Invalid access token claims");
  }

  return payload as AccessTokenClaims;
}

export function createRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
