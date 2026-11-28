import "dotenv/config";
import { config } from "./config/env";
import { prisma } from "./config/prisma";
import { runInvitationEmailWorker } from "./services/invitation-email.worker";

runInvitationEmailWorker(prisma, config)
  .catch((error: unknown) => {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error({ errorName }, "Invitation email worker stopped");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
