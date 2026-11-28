import { z } from "zod";

const durationPattern = /^[1-9]\d*[smhd]$/;
const optionalValue = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(
  (value) => value === "" ? undefined : value,
  schema.optional(),
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  GOOGLE_CLIENT_ID: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().regex(durationPattern).default("15m"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().regex(durationPattern).default("7d"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  RABBITMQ_URL: optionalValue(z.string().url()),
  SMTP_HOST: optionalValue(z.string().trim().min(1)),
  SMTP_PORT: optionalValue(z.coerce.number().int().min(1).max(65535)),
  SMTP_USER: optionalValue(z.string().trim().min(1)),
  SMTP_PASSWORD: optionalValue(z.string().min(1)),
  SMTP_FROM: optionalValue(z.email()),
  SMTP_SECURE: optionalValue(z.enum(["true", "false"])),
  // Gmail API over HTTPS: an alternative to SMTP for hosts that block SMTP ports (e.g. Render free).
  GMAIL_CLIENT_ID: optionalValue(z.string().trim().min(1)),
  GMAIL_CLIENT_SECRET: optionalValue(z.string().trim().min(1)),
  GMAIL_REFRESH_TOKEN: optionalValue(z.string().trim().min(1)),
  INVITATION_TOKEN_ENCRYPTION_KEY: optionalValue(
    z.string().regex(/^[A-Za-z0-9+/]{43}=$/, "Must be a base64-encoded 32-byte key"),
  ),
});

export type AppConfig = {
  nodeEnv: "development" | "test" | "production";
  port: number;
  googleClientId: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  cookieSecure: boolean;
  cookieSameSite: "lax" | "strict" | "none";
  clientOrigin: string;
  rabbitMqUrl?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  smtpFrom?: string;
  smtpSecure?: boolean;
  gmail?: { clientId: string; clientSecret: string; refreshToken: string };
  invitationTokenEncryptionKey?: string;
};

function durationInSeconds(value: string): number {
  const amount = Number.parseInt(value.slice(0, -1), 10);
  const unit = value.slice(-1);
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[unit as "s" | "m" | "h" | "d"];
  const duration = amount * multiplier;
  if (!Number.isSafeInteger(duration)) {
    throw new Error("JWT and refresh token durations must be safe positive integers");
  }
  return duration;
}

export function parseEnvironment(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    const invalidKeys = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid environment configuration: ${invalidKeys.join(", ")}`);
  }

  const value = result.data;
  const cookieSecure = value.COOKIE_SECURE === undefined
    ? value.NODE_ENV === "production"
    : value.COOKIE_SECURE === "true";

  if (value.NODE_ENV === "production" && !cookieSecure) {
    throw new Error("COOKIE_SECURE must be true in production");
  }
  if (value.COOKIE_SAME_SITE === "none" && !cookieSecure) {
    throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE is none");
  }
  if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD)) {
    throw new Error("SMTP_USER and SMTP_PASSWORD must be configured together");
  }
  const gmailValues = [value.GMAIL_CLIENT_ID, value.GMAIL_CLIENT_SECRET, value.GMAIL_REFRESH_TOKEN];
  if (gmailValues.some(Boolean) && !gmailValues.every(Boolean)) {
    throw new Error("GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN must be configured together");
  }
  if (
    value.INVITATION_TOKEN_ENCRYPTION_KEY
    && Buffer.from(value.INVITATION_TOKEN_ENCRYPTION_KEY, "base64").length !== 32
  ) {
    throw new Error("INVITATION_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes");
  }

  return {
    nodeEnv: value.NODE_ENV,
    port: value.PORT,
    googleClientId: value.GOOGLE_CLIENT_ID,
    jwtSecret: value.JWT_SECRET,
    accessTokenTtlSeconds: durationInSeconds(value.JWT_EXPIRES_IN),
    refreshTokenTtlSeconds: durationInSeconds(value.REFRESH_TOKEN_EXPIRES_IN),
    cookieSecure,
    cookieSameSite: value.COOKIE_SAME_SITE,
    clientOrigin: new URL(value.CLIENT_ORIGIN).origin,
    rabbitMqUrl: value.RABBITMQ_URL,
    smtpHost: value.SMTP_HOST,
    smtpPort: value.SMTP_PORT,
    smtpUser: value.SMTP_USER,
    smtpPassword: value.SMTP_PASSWORD,
    smtpFrom: value.SMTP_FROM,
    smtpSecure: value.SMTP_SECURE === undefined ? undefined : value.SMTP_SECURE === "true",
    gmail: value.GMAIL_CLIENT_ID && value.GMAIL_CLIENT_SECRET && value.GMAIL_REFRESH_TOKEN
      ? { clientId: value.GMAIL_CLIENT_ID, clientSecret: value.GMAIL_CLIENT_SECRET, refreshToken: value.GMAIL_REFRESH_TOKEN }
      : undefined,
    invitationTokenEncryptionKey: value.INVITATION_TOKEN_ENCRYPTION_KEY,
  };
}

export const config = parseEnvironment();
