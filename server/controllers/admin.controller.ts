import type { RequestHandler } from "express";
import { z } from "zod";
import {
  AdminDirectoryService,
  type AdminProjectListQuery,
  type AdminUserListQuery,
} from "../services/admin-directory.service";
import {
  ADMIN_AUDIT_ACTIONS,
  AdminAuditLogService,
  type AdminAuditLogQuery,
} from "../services/admin-audit-log.service";
import { AdminOverviewService } from "../services/admin-overview.service";
import { AppError } from "../utils/errors";

const overviewQuerySchema = z.object({
  range: z.enum(["7d", "30d", "90d"]).default("30d"),
}).strict();

const userListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
}).strict();

const projectListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "overdue"]).default("all"),
  sort: z.enum(["deadline", "progress"]).default("deadline"),
}).strict();

const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  search: z.string().trim().max(100).default(""),
  action: z.enum(["all", ...ADMIN_AUDIT_ACTIONS]).default("all"),
}).strict();

function parseListQuery<T>(
  schema: z.ZodType<T>,
  query: unknown,
  message: string,
): T {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new AppError(400, "invalid_request", message);
  }
  return result.data;
}

export function createAdminController(
  adminOverviewService: AdminOverviewService,
  adminDirectoryService: AdminDirectoryService,
  adminAuditLogService: AdminAuditLogService,
) {
  return {
    overview: (async (request, response) => {
      const query = overviewQuerySchema.safeParse(request.query);
      if (!query.success) {
        throw new AppError(400, "invalid_request", "Range must be 7d, 30d, or 90d");
      }

      const overview = await adminOverviewService.getOverview(query.data.range);
      response.status(200).json(overview);
    }) satisfies RequestHandler,

    users: (async (request, response) => {
      const query = parseListQuery<AdminUserListQuery>(
        userListQuerySchema,
        request.query,
        "Page, search, or user status is invalid",
      );
      const result = await adminDirectoryService.listUsers(query);
      response.status(200).json(result);
    }) satisfies RequestHandler,

    projects: (async (request, response) => {
      const query = parseListQuery<AdminProjectListQuery>(
        projectListQuerySchema,
        request.query,
        "Page, search, project status, or sort order is invalid",
      );
      const result = await adminDirectoryService.listProjects(query);
      response.status(200).json(result);
    }) satisfies RequestHandler,

    auditLogs: (async (request, response) => {
      const query = parseListQuery<AdminAuditLogQuery>(
        auditLogQuerySchema,
        request.query,
        "Page, search, or audit action is invalid",
      );
      const result = await adminAuditLogService.list(query);
      response.status(200).json(result);
    }) satisfies RequestHandler,
  };
}
