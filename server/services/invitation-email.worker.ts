import type { Channel, ConfirmChannel, ConsumeMessage } from "amqplib";
import amqp from "amqplib";
import nodemailer, { type Transporter } from "nodemailer";
import { OAuth2Client } from "google-auth-library";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import { decryptInvitationToken, hashInvitationToken } from "../utils/invitation-tokens";

const exchange = "project.invitation.email";
const routingKey = "send";
const queue = "project.invitation.email";
const deadLetterExchange = "project.invitation.dead";
const deadLetterQueue = "project.invitation.email.dead";
const maximumAttempts = 5;
const maximumPublishAttempts = 8;
const pollIntervalMs = 1000;

type ClaimedOutbox = { id: string; attempts: number };
type OutboxMessage = {
  id: string;
  tokenCiphertext: string | null;
  tokenIv: string | null;
  tokenAuthTag: string | null;
  invitation: {
    id: string;
    email: string | null;
    tokenHash: string;
    status: string;
    expiresAt: Date;
    project: { name: string };
  };
};

const delay = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function logFailure(context: string, error: unknown): void {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const errorCode = typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : undefined;
  console.error({ context, errorName, errorCode }, "Invitation email worker operation failed");
}

/**
 * Sends through the Gmail REST API (HTTPS, port 443) instead of SMTP, for hosts that
 * block outbound SMTP ports. Nodemailer still builds the MIME message; we only post it.
 */
function createGmailApiTransport(gmail: NonNullable<AppConfig["gmail"]>): Transporter {
  const auth = new OAuth2Client(gmail.clientId, gmail.clientSecret);
  auth.setCredentials({ refresh_token: gmail.refreshToken });
  return nodemailer.createTransport({
    name: "gmail-api",
    version: "1.0.0",
    send(mail, callback) {
      mail.message.build()
        .then((raw) => auth.request<{ id: string }>({
          url: "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
          method: "POST",
          data: { raw: raw.toString("base64url") },
          timeout: 30_000,
        }))
        .then((response) => callback(null, {
          envelope: mail.message.getEnvelope(),
          messageId: response.data.id,
        }))
        .catch((error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), undefined as never));
    },
  });
}

function createTransport(config: AppConfig): Transporter {
  if (!config.smtpFrom || (!config.smtpHost && !config.gmail)) {
    throw new Error("SMTP_FROM and either SMTP_HOST or the GMAIL_* variables must be configured for invitation delivery");
  }
  if (!config.rabbitMqUrl) {
    throw new Error("RABBITMQ_URL must be configured for invitation delivery");
  }
  if (!config.invitationTokenEncryptionKey) {
    throw new Error("INVITATION_TOKEN_ENCRYPTION_KEY must be configured for invitation delivery");
  }

  if (config.gmail) return createGmailApiTransport(config.gmail);

  const port = config.smtpPort ?? 587;
  return nodemailer.createTransport({
    host: config.smtpHost,
    port,
    secure: config.smtpSecure ?? port === 465,
    auth: config.smtpUser && config.smtpPassword
      ? { user: config.smtpUser, pass: config.smtpPassword }
      : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

async function assertTopology(channel: Channel): Promise<void> {
  await channel.assertExchange(exchange, "direct", { durable: true });
  await channel.assertExchange(deadLetterExchange, "direct", { durable: true });
  await channel.assertQueue(deadLetterQueue, { durable: true });
  await channel.bindQueue(deadLetterQueue, deadLetterExchange, "failed");
  await channel.assertQueue(queue, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": deadLetterExchange,
      "x-dead-letter-routing-key": "failed",
    },
  });
  await channel.bindQueue(queue, exchange, routingKey);
}

function publishConfirmed(
  channel: ConfirmChannel,
  routing: string,
  payload: Buffer,
): Promise<void> {
  return new Promise((resolve, reject) => {
    channel.publish(
      exchange,
      routing,
      payload,
      { persistent: true, contentType: "application/json" },
      (error) => error ? reject(error) : resolve(),
    );
  });
}

async function markInvitationDeliveryFailed(
  prisma: PrismaClient,
  outboxId: string,
  invitationId: string,
  tokenHash: string,
  now: Date,
): Promise<void> {
  await prisma.projectInvitation.updateMany({
    where: { id: invitationId, status: "pending", tokenHash },
    data: { emailStatus: "failed" },
  });
  await prisma.emailOutbox.updateMany({
    where: { id: outboxId, status: { in: ["pending", "publishing", "processing"] } },
    data: {
      status: "failed",
      tokenCiphertext: null,
      tokenIv: null,
      tokenAuthTag: null,
      lockedUntil: null,
      processedAt: now,
      lastError: "Delivery attempts exhausted",
    },
  });
}

async function publishPendingOutbox(
  prisma: PrismaClient,
  channel: ConfirmChannel,
): Promise<void> {
  const claimed = await prisma.$transaction((transaction) => transaction.$queryRaw<ClaimedOutbox[]>`
    UPDATE "email_outbox" AS outbox
    SET "status" = 'publishing',
        "publish_attempts" = outbox."publish_attempts" + 1,
        "locked_until" = NOW() + INTERVAL '30 seconds',
        "updated_at" = NOW()
    WHERE outbox."id" IN (
      SELECT candidate."id"
      FROM "email_outbox" AS candidate
      WHERE (
        (candidate."status" = 'pending' AND candidate."available_at" <= NOW())
        OR (candidate."status" = 'publishing' AND candidate."locked_until" <= NOW())
        OR (candidate."status" = 'published' AND candidate."locked_until" <= NOW())
        OR (candidate."status" = 'published' AND candidate."locked_until" IS NULL)
      )
      ORDER BY candidate."available_at", candidate."created_at"
      LIMIT 20
      FOR UPDATE SKIP LOCKED
    )
    RETURNING outbox."id", outbox."publish_attempts" AS attempts
  `);

  for (const item of claimed) {
    const record = await prisma.emailOutbox.findUnique({
      where: { id: item.id },
      select: {
        id: true,
        invitation: {
          select: {
            id: true,
            email: true,
            tokenHash: true,
            status: true,
            expiresAt: true,
          },
        },
      },
    });

    if (
      !record
      || record.invitation.status !== "pending"
      || record.invitation.expiresAt <= new Date()
      || !record.invitation.email
    ) {
      const now = new Date();
      if (record?.invitation.status === "pending" && record.invitation.expiresAt <= now) {
        await prisma.projectInvitation.updateMany({
          where: { id: record.invitation.id, status: "pending" },
          data: { status: "expired" },
        });
      }
      await prisma.emailOutbox.updateMany({
        where: { id: item.id, status: "publishing" },
        data: {
          status: "cancelled",
          tokenCiphertext: null,
          tokenIv: null,
          tokenAuthTag: null,
          lockedUntil: null,
          processedAt: now,
        },
      });
      continue;
    }

    try {
      await publishConfirmed(channel, routingKey, Buffer.from(JSON.stringify({ outboxId: item.id })));
      await prisma.emailOutbox.updateMany({
        where: { id: item.id, status: "publishing" },
        data: {
          status: "published",
          publishedAt: new Date(),
          lockedUntil: new Date(Date.now() + 30_000),
        },
      });
      console.info({ event: "outbox.published", outboxId: item.id, publishAttempt: item.attempts });
    } catch (error) {
      logFailure("publish", error);
      if (item.attempts >= maximumPublishAttempts) {
        await markInvitationDeliveryFailed(
          prisma,
          item.id,
          record.invitation.id,
          record.invitation.tokenHash,
          new Date(),
        );
      } else {
        const backoffMs = Math.min(60_000, 1000 * (2 ** item.attempts));
        await prisma.emailOutbox.updateMany({
          where: { id: item.id, status: "publishing" },
          data: {
            status: "pending",
            availableAt: new Date(Date.now() + backoffMs),
            lockedUntil: null,
            lastError: "Broker publish failed",
          },
        });
      }
    }
  }
}

async function claimOutboxForDelivery(
  prisma: PrismaClient,
  outboxId: string,
): Promise<ClaimedOutbox | null> {
  while (true) {
    const rows = await prisma.$queryRaw<ClaimedOutbox[]>`
      UPDATE "email_outbox"
      SET "status" = 'processing',
          "attempts" = "attempts" + 1,
          "locked_until" = NOW() + INTERVAL '2 minutes',
          "updated_at" = NOW()
      WHERE "id" = ${outboxId}::uuid
        AND (
          "status" = 'published'
          OR ("status" = 'processing' AND "locked_until" <= NOW())
        )
      RETURNING "id", "attempts"
    `;
    if (rows[0]) return rows[0];

    const current = await prisma.emailOutbox.findUnique({
      where: { id: outboxId },
      select: { status: true, lockedUntil: true },
    });
    if (current?.status === "publishing") {
      await delay(50);
      continue;
    }
    if (current?.status !== "processing" || !current.lockedUntil) return null;

    const waitMs = current.lockedUntil.getTime() - Date.now();
    if (waitMs <= 0) continue;
    await delay(Math.min(waitMs + 50, 30_000));
  }
}

async function completeOutbox(
  prisma: PrismaClient,
  outboxId: string,
  invitationId: string,
  tokenHash: string,
): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    await transaction.emailOutbox.updateMany({
      where: { id: outboxId, status: "processing" },
      data: {
        status: "sent",
        tokenCiphertext: null,
        tokenIv: null,
        tokenAuthTag: null,
        lockedUntil: null,
        processedAt: now,
        lastError: null,
      },
    });
    await transaction.projectInvitation.updateMany({
      where: { id: invitationId, status: "pending", tokenHash },
      data: { emailStatus: "sent" },
    });
  });
}

async function failOutboxAttempt(
  prisma: PrismaClient,
  outboxId: string,
  invitationId: string,
  tokenHash: string,
  attempts: number,
  error: unknown,
): Promise<boolean> {
  const now = new Date();
  const terminal = attempts >= maximumAttempts;
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const errorCode = typeof error === "object" && error !== null && "code" in error
    ? ` (${String(error.code)})`
    : "";
  const lastError = `${errorName}${errorCode}`.slice(0, 500);

  await prisma.$transaction(async (transaction) => {
    await transaction.emailOutbox.updateMany({
      where: { id: outboxId, status: "processing" },
      data: terminal
        ? {
            status: "failed",
            tokenCiphertext: null,
            tokenIv: null,
            tokenAuthTag: null,
            lockedUntil: null,
            processedAt: now,
            lastError,
          }
        : {
            status: "pending",
            availableAt: new Date(now.getTime() + Math.min(60_000, 1000 * (2 ** attempts))),
            lockedUntil: null,
            lastError,
          },
    });
    if (terminal) {
      await transaction.projectInvitation.updateMany({
        where: { id: invitationId, status: "pending", tokenHash },
        data: { emailStatus: "failed" },
      });
    }
  });
  return terminal;
}

async function processMessage(
  prisma: PrismaClient,
  config: AppConfig,
  transporter: Transporter,
  channel: Channel,
  message: ConsumeMessage,
): Promise<void> {
  let payload: { outboxId?: unknown };
  try {
    payload = JSON.parse(message.content.toString("utf8")) as { outboxId?: unknown };
  } catch {
    channel.nack(message, false, false);
    return;
  }
  if (typeof payload.outboxId !== "string") {
    channel.nack(message, false, false);
    return;
  }

  const claimed = await claimOutboxForDelivery(prisma, payload.outboxId);
  if (!claimed) {
    channel.ack(message);
    return;
  }

  const record = await prisma.emailOutbox.findUnique({
    where: { id: claimed.id },
    select: {
      id: true,
      tokenCiphertext: true,
      tokenIv: true,
      tokenAuthTag: true,
      invitation: {
        select: {
          id: true,
          email: true,
          tokenHash: true,
          status: true,
          expiresAt: true,
          project: { select: { name: true } },
        },
      },
    },
  }) as OutboxMessage | null;

  if (
    !record
    || record.invitation.status !== "pending"
    || record.invitation.expiresAt <= new Date()
    || !record.invitation.email
  ) {
    const now = new Date();
    if (record?.invitation.status === "pending" && record.invitation.expiresAt <= now) {
      await prisma.projectInvitation.updateMany({
        where: { id: record.invitation.id, status: "pending" },
        data: { status: "expired" },
      });
    }
    await prisma.emailOutbox.updateMany({
      where: { id: claimed.id, status: "processing" },
      data: {
        status: "cancelled",
        tokenCiphertext: null,
        tokenIv: null,
        tokenAuthTag: null,
        lockedUntil: null,
        processedAt: now,
      },
    });
    channel.ack(message);
    return;
  }

  try {
    if (!record.tokenCiphertext || !record.tokenIv || !record.tokenAuthTag) {
      throw new Error("Invitation token is unavailable");
    }
    const token = decryptInvitationToken({
      ciphertext: record.tokenCiphertext,
      iv: record.tokenIv,
      authTag: record.tokenAuthTag,
    }, config.invitationTokenEncryptionKey!);
    const tokenHash = hashInvitationToken(token);
    if (tokenHash !== record.invitation.tokenHash) {
      await prisma.emailOutbox.updateMany({
        where: { id: claimed.id, status: "processing" },
        data: {
          status: "cancelled",
          tokenCiphertext: null,
          tokenIv: null,
          tokenAuthTag: null,
          lockedUntil: null,
          processedAt: new Date(),
        },
      });
      channel.ack(message);
      return;
    }

    console.info({
      event: "invitation.email_sending",
      outboxId: claimed.id,
      invitationId: record.invitation.id,
      attempt: claimed.attempts,
    });
    const invitationUrl = new URL("/invite", config.clientOrigin);
    invitationUrl.searchParams.set("token", token);
    await transporter.sendMail({
      from: config.smtpFrom,
      to: record.invitation.email,
      subject: `Lời mời tham gia đồ án ${record.invitation.project.name}`,
      text: [
        `Bạn được mời tham gia đồ án "${record.invitation.project.name}".`,
        "",
        "Đăng nhập Google bằng đúng địa chỉ email nhận thư, sau đó xác nhận lời mời:",
        invitationUrl.toString(),
        "",
        `Lời mời hết hạn vào ${record.invitation.expiresAt.toISOString()}.`,
      ].join("\n"),
    });
    await completeOutbox(prisma, claimed.id, record.invitation.id, tokenHash);
    console.info({
      event: "invitation.email_accepted_by_smtp",
      outboxId: claimed.id,
      invitationId: record.invitation.id,
      attempt: claimed.attempts,
    });
    channel.ack(message);
  } catch (error) {
    logFailure("send", error);
    console.error({
      event: "invitation.email_failed",
      outboxId: claimed.id,
      invitationId: record.invitation.id,
      attempt: claimed.attempts,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorCode: typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : undefined,
    }, "Invitation email delivery attempt failed");
    const terminal = await failOutboxAttempt(
      prisma,
      claimed.id,
      record.invitation.id,
      record.invitation.tokenHash,
      claimed.attempts,
      error,
    );
    if (terminal) {
      channel.nack(message, false, false);
    } else {
      channel.ack(message);
    }
  }
}

async function releaseOutboxForRetry(prisma: PrismaClient, message: ConsumeMessage): Promise<void> {
  try {
    const payload: unknown = JSON.parse(message.content.toString("utf8"));
    if (typeof payload === "object" && payload !== null && "outboxId" in payload) {
      const outboxId = payload.outboxId;
      if (typeof outboxId === "string") {
        await prisma.emailOutbox.updateMany({
          where: { id: outboxId, status: "processing" },
          data: {
            status: "pending",
            availableAt: new Date(Date.now() + 5000),
            lockedUntil: null,
            lastError: "Worker processing interrupted",
          },
        });
      }
    }
  } catch (error) {
    logFailure("release-retry", error);
    throw error;
  }
}

async function runWorkerSession(
  prisma: PrismaClient,
  config: AppConfig,
  transporter: Transporter,
  signal: AbortSignal,
): Promise<void> {
  const connection = await amqp.connect(config.rabbitMqUrl!);
  const publisher = await connection.createConfirmChannel();
  const consumer = await connection.createChannel();
  await assertTopology(publisher);
  await assertTopology(consumer);
  await consumer.prefetch(5);

  let publishing = false;
  const publishTimer = setInterval(() => {
    if (publishing) return;
    publishing = true;
    void publishPendingOutbox(prisma, publisher)
      .catch((error: unknown) => logFailure("outbox-publisher", error))
      .finally(() => { publishing = false; });
  }, pollIntervalMs);

  await consumer.consume(queue, (message) => {
    if (!message) return;
    void processMessage(prisma, config, transporter, consumer, message)
      .catch(async (error: unknown) => {
        logFailure("consumer", error);
        try {
          await releaseOutboxForRetry(prisma, message);
          consumer.ack(message);
        } catch {
          consumer.nack(message, false, true);
        }
      });
  });

  let abortHandler: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      connection.once("close", resolve);
      connection.once("error", reject);
      abortHandler = () => {
        void connection.close().then(resolve, reject);
      };
      signal.addEventListener("abort", abortHandler, { once: true });
      if (signal.aborted) abortHandler();
    });
  } finally {
    if (abortHandler) signal.removeEventListener("abort", abortHandler);
    clearInterval(publishTimer);
    await Promise.allSettled([consumer.close(), publisher.close()]);
  }
}

export async function runInvitationEmailWorker(
  prisma: PrismaClient,
  config: AppConfig,
): Promise<void> {
  const transporter = createTransport(config);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    while (!controller.signal.aborted) {
      try {
        await runWorkerSession(prisma, config, transporter, controller.signal);
      } catch (error) {
        logFailure("connection", error);
      }
      if (!controller.signal.aborted) await delay(5000);
    }
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    transporter.close();
  }
}
