import axios, { type AxiosResponse } from 'axios'
import { z } from 'zod'
import { apiClient } from './http'

const adminOverviewRangeSchema = z.enum(['7d', '30d', '90d'])
const countSchema = z.number().int().nonnegative()
const adminPaginationSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.literal(20),
  total: countSchema,
  totalPages: z.number().int().positive(),
})

const adminOverviewSchema = z.object({
  range: adminOverviewRangeSchema,
  period: z.object({
    start: z.string(),
    end: z.string(),
  }),
  metrics: z.object({
    totalUsers: countSchema,
    activeProjects: countSchema,
    completedTasks: countSchema,
  }),
  alerts: z.object({
    overdueProjects: countSchema,
  }),
  projectCreationSeries: z.array(z.object({
    start: z.string(),
    end: z.string(),
    count: countSchema,
  })),
  recentActivity: z.array(z.object({
    id: z.string().uuid(),
    actor: z.string(),
    action: z.string(),
    subject: z.string(),
    project: z.string(),
    createdAt: z.string(),
  })),
})

const adminUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable(),
  status: z.string(),
  projectCount: countSchema,
  joinedAt: z.string(),
})

const adminUsersSchema = z.object({
  users: z.array(adminUserSchema),
  pagination: adminPaginationSchema,
})

const adminProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  course: z.string(),
  leader: z.string(),
  memberCount: countSchema,
  progress: z.number().int().min(0).max(100),
  deadline: z.string().nullable(),
  status: z.string(),
})

const adminProjectsSchema = z.object({
  projects: z.array(adminProjectSchema),
  pagination: adminPaginationSchema,
  counts: z.object({
    all: countSchema,
    active: countSchema,
    overdue: countSchema,
  }),
})

const adminAuditActionSchema = z.enum([
  'user.registered',
  'project.created',
  'project.deadline_changed',
  'task.created',
  'task.status_changed',
  'task.difficulty_changed',
  'task.comment.created',
  'invitation.created',
  'invitation.accepted',
  'invitation.resent',
  'invitation.revoked',
  'evaluation.opened',
  'evaluation.closed',
  'evaluation.rating_submitted',
  'evaluation.grade_set',
  'evaluation.finalized',
  'evaluation.unlocked',
])

const adminAuditLogsSchema = z.object({
  logs: z.array(z.object({
    id: z.string().uuid(),
    actorUserId: z.string().uuid().nullable(),
    actorType: z.enum(['user', 'admin', 'system']),
    actorName: z.string(),
    action: adminAuditActionSchema,
    entityType: z.string(),
    entityId: z.string().uuid().nullable(),
    entityName: z.string().nullable(),
    projectName: z.string().nullable(),
    details: z.object({
      fromStatus: z.string().nullable(),
      toStatus: z.string().nullable(),
    }).nullable(),
    createdAt: z.string(),
  })),
  pagination: adminPaginationSchema,
})

const apiErrorSchema = z.object({
  error: z.object({ message: z.string() }),
})

export type AdminUserStatusFilter = 'all' | 'active' | 'inactive'
export type AdminProjectStatusFilter = 'all' | 'active' | 'overdue'
export type AdminProjectSort = 'deadline' | 'progress'
export type AdminAuditAction = z.infer<typeof adminAuditActionSchema>
export type AdminAuditActionFilter = 'all' | AdminAuditAction
export type AdminOverviewRange = z.infer<typeof adminOverviewRangeSchema>
export type AdminOverview = z.infer<typeof adminOverviewSchema>
export type AdminUsersResponse = z.infer<typeof adminUsersSchema>
export type AdminProjectsResponse = z.infer<typeof adminProjectsSchema>
export type AdminAuditLogsResponse = z.infer<typeof adminAuditLogsSchema>

async function parseAdminResponse<T>(
  request: Promise<AxiosResponse<unknown>>,
  schema: z.ZodType<T>,
): Promise<T> {
  try {
    const response = await request
    return schema.parse(response.data)
  } catch (cause) {
    if (axios.isAxiosError(cause)) {
      const parsedError = apiErrorSchema.safeParse(cause.response?.data)
      if (parsedError.success) {
        throw new Error(parsedError.data.error.message, { cause })
      }
    }
    throw cause
  }
}

export async function getAdminOverviewRequest(range: AdminOverviewRange): Promise<AdminOverview> {
  return parseAdminResponse(
    apiClient.get<unknown>('/api/admin/overview', { params: { range } }),
    adminOverviewSchema,
  )
}

export async function getAdminUsersRequest({
  page,
  search,
  status,
}: {
  page: number
  search: string
  status: AdminUserStatusFilter
}): Promise<AdminUsersResponse> {
  return parseAdminResponse(
    apiClient.get<unknown>('/api/admin/users', { params: { page, search, status } }),
    adminUsersSchema,
  )
}

export async function getAdminProjectsRequest({
  page,
  search,
  status,
  sort,
}: {
  page: number
  search: string
  status: AdminProjectStatusFilter
  sort: AdminProjectSort
}): Promise<AdminProjectsResponse> {
  return parseAdminResponse(
    apiClient.get<unknown>('/api/admin/projects', { params: { page, search, status, sort } }),
    adminProjectsSchema,
  )
}

export async function getAdminAuditLogsRequest({
  page,
  search,
  action,
}: {
  page: number
  search: string
  action: AdminAuditActionFilter
}): Promise<AdminAuditLogsResponse> {
  return parseAdminResponse(
    apiClient.get<unknown>('/api/admin/audit-logs', { params: { page, search, action } }),
    adminAuditLogsSchema,
  )
}
