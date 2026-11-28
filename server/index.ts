import "dotenv/config";
import { createServer } from "node:http";
import { OAuth2Client } from "google-auth-library";
import { createApp } from "./app";
import { config } from "./config/env";
import { prisma } from "./config/prisma";
import type { TaskCommentPublisher } from "./models/task-comment";
import { createTaskCommentRealtime } from "./realtime/task-comments";
import { AuthService } from "./services/auth.service";
import { startKeepAlive } from "./utils/keep-alive";

const googleClient = new OAuth2Client(config.googleClientId);
const authService = new AuthService(prisma, googleClient, config);
let taskCommentRealtime: ReturnType<typeof createTaskCommentRealtime> | null = null;
const taskCommentPublisher: TaskCommentPublisher = {
  publish(projectId, taskId, comment) {
    if (!taskCommentRealtime) {
      throw new Error("Task comment realtime server is not initialized");
    }
    taskCommentRealtime.publish(projectId, taskId, comment);
  },
};
const app = createApp({ authService, prisma, config, taskCommentPublisher });
const server = createServer(app);
taskCommentRealtime = createTaskCommentRealtime(server, prisma, config);
const host = config.nodeEnv === "production" ? "0.0.0.0" : "127.0.0.1";
server.listen(config.port, host, () => {
  console.info(`Authentication API listening on http://localhost:${config.port}`);
  if (config.nodeEnv === "production") startKeepAlive();
});

async function shutdown(): Promise<void> {
  const realtime = taskCommentRealtime;
  if (!realtime) {
    throw new Error("Task comment realtime server is not initialized");
  }
  await new Promise<void>((resolve) => realtime.close(resolve));
  await prisma.$disconnect();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
