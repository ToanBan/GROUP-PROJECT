import { Prisma, type PrismaClient } from "@prisma/client";

const ADMIN_LIST_PAGE_SIZE = 20;

export const ADMIN_AUDIT_ACTIONS = [
  "user.registered",
  "project.created",
  "project.deadline_changed",
  "task.created",
  "task.status_changed",
  "task.difficulty_changed",
  "task.comment.created",
  "invitation.created",
  "invitation.accepted",
  "invitation.resent",
  "invitation.revoked",
  "evaluation.opened",
  "evaluation.closed",
  "evaluation.rating_submitted",
  "evaluation.grade_set",
  "evaluation.finalized",
  "evaluation.unlocked",
] as const;

export type AdminAuditAction = typeof ADMIN_AUDIT_ACTIONS[number];

export type AdminAuditLogQuery = {
  page: number;
  search: string;
  action: "all" | AdminAuditAction;
};

const auditLogSelection = {
  id: true,
  actorUserId: true,
  actorType: true,
  actorName: true,
  action: true,
  entityType: true,
  entityId: true,
  entityName: true,
  projectName: true,
  metadata: true,
  createdAt: true,
} satisfies Prisma.AuditLogSelect;

type AuditLogRecord = Prisma.AuditLogGetPayload<{
  select: typeof auditLogSelection;
}>;

function getPagination(page: number, total: number) {
  return {
    page,
    pageSize: ADMIN_LIST_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / ADMIN_LIST_PAGE_SIZE)),
  };
}

function getStatusDetails(metadata: Prisma.JsonValue | null) {
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) {
    return null;
  }
  const fromStatus = "fromStatus" in metadata && typeof metadata.fromStatus === "string"
    ? metadata.fromStatus
    : null;
  const toStatus = "toStatus" in metadata && typeof metadata.toStatus === "string"
    ? metadata.toStatus
    : null;
  return fromStatus || toStatus ? { fromStatus, toStatus } : null;
}

function serializeAuditLog(log: AuditLogRecord) {
  return {
    id: log.id,
    actorUserId: log.actorUserId,
    actorType: log.actorType,
    actorName: log.actorName,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    entityName: log.entityName,
    projectName: log.projectName,
    details: getStatusDetails(log.metadata),
    createdAt: log.createdAt.toISOString(),
  };
}

export class AdminAuditLogService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(query: AdminAuditLogQuery) {
    const clauses: Prisma.AuditLogWhereInput[] = [];

    if (query.action !== "all") {
      clauses.push({ action: query.action });
    }

    if (query.search) {
      clauses.push({
        OR: [
          { action: { contains: query.search, mode: "insensitive" } },
          { actorName: { contains: query.search, mode: "insensitive" } },
          { entityName: { contains: query.search, mode: "insensitive" } },
          { projectName: { contains: query.search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.AuditLogWhereInput = clauses.length ? { AND: clauses } : {};
    const skip = (query.page - 1) * ADMIN_LIST_PAGE_SIZE;
    const [total, logs] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: ADMIN_LIST_PAGE_SIZE,
        select: auditLogSelection,
      }),
    ]);

    return {
      logs: logs.map(serializeAuditLog),
      pagination: getPagination(query.page, total),
    };
  }
}
