import { Prisma, type PrismaClient } from "@prisma/client";

type AuditLogWriter = Pick<Prisma.TransactionClient, "auditLog"> | Pick<PrismaClient, "auditLog">;

export type AuditLogInput = {
  actorUserId?: string | null;
  actorType?: "user" | "admin" | "system";
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  metadata?: Prisma.InputJsonValue;
};

export function writeAuditLog(database: AuditLogWriter, input: AuditLogInput) {
  return database.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      actorType: input.actorType ?? "user",
      actorName: input.actorName,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      entityName: input.entityName ?? null,
      projectId: input.projectId ?? null,
      projectName: input.projectName ?? null,
      ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
    },
  });
}
