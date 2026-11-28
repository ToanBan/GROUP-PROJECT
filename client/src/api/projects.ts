import axios, { type AxiosResponse } from 'axios'
import { z } from 'zod'
import { apiClient } from './http'

const memberSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid().nullable(),
  member_type: z.enum(['manual', 'registered']),
  display_name: z.string(),
  role: z.string(),
  status: z.string(),
})

const invitationSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  status: z.enum(['pending', 'accepted', 'revoked', 'expired']),
  email_status: z.enum(['queued', 'sent', 'failed']),
  expires_at: z.string(),
  accepted_at: z.string().nullable(),
  created_at: z.string(),
})

const presentationTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  colors: z.array(z.string()),
  preview: z.string(),
})

const taskSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']),
  priority: z.enum(['low', 'medium', 'high']),
  difficulty: z.enum(['easy', 'medium', 'hard', 'very_hard']),
  due_at: z.string().nullable(),
  assignee_member_id: z.string().uuid().nullable(),
  assignee: z.object({ display_name: z.string() }).nullable(),
})

const taskCommentSchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  task_id: z.string().uuid(),
  author_member_id: z.string().uuid(),
  author: z.object({ display_name: z.string() }),
  content: z.string(),
  created_at: z.string(),
})

const projectSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  course: z.string(),
  end_date: z.string().nullable(),
  status: z.string(),
  evaluation_status: z.enum(['pending', 'open', 'closed', 'finalized']).nullable(),
  members: z.array(memberSchema),
  tasks: z.array(taskSchema),
})

const projectListSchema = z.object({
  projects: z.array(projectSchema),
})

const createProjectResponseSchema = z.object({
  project: projectSchema,
})

const createTaskResponseSchema = z.object({
  task: taskSchema,
})

const taskCommentListResponseSchema = z.object({
  comments: z.array(taskCommentSchema),
})

const taskCommentResponseSchema = z.object({
  comment: taskCommentSchema,
})

const invitationListResponseSchema = z.object({
  invitations: z.array(invitationSchema),
})

const presentationTemplateListResponseSchema = z.object({
  templates: z.array(presentationTemplateSchema),
})

const invitationResponseSchema = z.object({
  invitation: invitationSchema,
})

const createInvitationsResponseSchema = invitationListResponseSchema

const acceptInvitationResponseSchema = z.object({
  project_id: z.string().uuid(),
  member_id: z.string().uuid(),
})

const apiErrorSchema = z.object({
  error: z.object({ message: z.string() }),
})

const projectsUrl = '/api/projects'

export type ProjectApi = z.infer<typeof projectSchema>
export type ProjectMemberApi = z.infer<typeof memberSchema>
export type ProjectInvitationApi = z.infer<typeof invitationSchema>
export type PresentationTemplateApi = z.infer<typeof presentationTemplateSchema>
export type TaskApi = z.infer<typeof taskSchema>
export type TaskApiStatus = TaskApi['status']
export type TaskApiPriority = TaskApi['priority']
export type TaskApiDifficulty = TaskApi['difficulty']
export type TaskCommentApi = z.infer<typeof taskCommentSchema>

export type CreateProjectInput = {
  name: string
  course: string
  end_date: string | null
}

export type CreateTaskInput = {
  title: string
  description: string | null
  priority: TaskApiPriority
  difficulty: TaskApiDifficulty
  assignee_member_id: string | null
  due_at: string | null
}

async function parseResponse<T>(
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

export async function getMyProjects(): Promise<ProjectApi[]> {
  const result = await parseResponse(apiClient.get<unknown>(projectsUrl), projectListSchema)
  return result.projects
}

export async function createProjectRequest(
  input: CreateProjectInput,
): Promise<ProjectApi> {
  const result = await parseResponse(
    apiClient.post<unknown>(projectsUrl, input),
    createProjectResponseSchema,
  )
  return result.project
}

export async function updateProjectDeadlineRequest(
  projectId: string,
  endDate: string | null,
): Promise<ProjectApi> {
  const result = await parseResponse(
    apiClient.patch<unknown>(`${projectsUrl}/${encodeURIComponent(projectId)}/deadline`, { end_date: endDate }),
    createProjectResponseSchema,
  )
  return result.project
}

export async function getProjectInvitationsRequest(
  projectId: string,
): Promise<ProjectInvitationApi[]> {
  const result = await parseResponse(
    apiClient.get<unknown>(`${projectsUrl}/${encodeURIComponent(projectId)}/invitations`),
    invitationListResponseSchema,
  )
  return result.invitations
}

export async function createProjectInvitationsRequest(
  projectId: string,
  emails: string[],
): Promise<ProjectInvitationApi[]> {
  const result = await parseResponse(
    apiClient.post<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/invitations`,
      { emails },
    ),
    createInvitationsResponseSchema,
  )
  return result.invitations
}

export async function resendProjectInvitationRequest(
  projectId: string,
  invitationId: string,
): Promise<ProjectInvitationApi> {
  const result = await parseResponse(
    apiClient.post<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(invitationId)}/resend`,
    ),
    invitationResponseSchema,
  )
  return result.invitation
}

export async function revokeProjectInvitationRequest(
  projectId: string,
  invitationId: string,
): Promise<ProjectInvitationApi> {
  const result = await parseResponse(
    apiClient.post<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(invitationId)}/revoke`,
    ),
    invitationResponseSchema,
  )
  return result.invitation
}

export async function acceptProjectInvitationRequest(token: string): Promise<string> {
  const result = await parseResponse(
    apiClient.post<unknown>('/api/project-invitations/accept', { token }),
    acceptInvitationResponseSchema,
  )
  return result.project_id
}

export async function createTaskRequest(
  projectId: string,
  input: CreateTaskInput,
): Promise<TaskApi> {
  const result = await parseResponse(
    apiClient.post<unknown>(`${projectsUrl}/${encodeURIComponent(projectId)}/tasks`, input),
    createTaskResponseSchema,
  )
  return result.task
}

export async function updateTaskStatusRequest(
  projectId: string,
  taskId: string,
  status: TaskApiStatus,
): Promise<TaskApi> {
  const result = await parseResponse(
    apiClient.patch<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/status`,
      { status },
    ),
    createTaskResponseSchema,
  )
  return result.task
}

export async function updateTaskDifficultyRequest(
  projectId: string,
  taskId: string,
  difficulty: TaskApiDifficulty,
): Promise<TaskApi> {
  const result = await parseResponse(
    apiClient.patch<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/difficulty`,
      { difficulty },
    ),
    createTaskResponseSchema,
  )
  return result.task
}

// ---------------------------------------------------------------- contribution evaluation

const evaluationViewSchema = z.object({
  viewer: z.object({ member_id: z.string().uuid(), is_leader: z.boolean() }),
  members: z.array(z.object({ id: z.string().uuid(), display_name: z.string(), role: z.string() })),
  evaluation: z.object({
    status: z.enum(['pending', 'open', 'closed', 'finalized']),
    opened_at: z.string().nullable(),
    closes_at: z.string().nullable(),
    closed_at: z.string().nullable(),
    group_grade: z.number().nullable(),
    finalized_at: z.string().nullable(),
  }).nullable(),
  submission: z.object({
    submitted_count: z.number(),
    required_count: z.number(),
    total: z.number(),
    has_submitted: z.boolean(),
    submitted_member_ids: z.array(z.string().uuid()).nullable(),
  }),
  my_ratings: z.array(z.object({
    ratee_member_id: z.string().uuid(),
    stars: z.number(),
    comment: z.string().nullable(),
  })),
  results: z.object({
    peer_visible: z.boolean(),
    member_count: z.number(),
    fair_share: z.number(),
    total_task_points: z.number(),
    peer: z.object({
      submitted_count: z.number(),
      required_count: z.number(),
      applied: z.boolean(),
      neutral_stars: z.number().nullable(),
    }),
    members: z.array(z.object({
      member_id: z.string().uuid(),
      display_name: z.string(),
      completed_tasks: z.number(),
      late_tasks: z.number(),
      no_deadline_tasks: z.number(),
      task_points: z.number(),
      task_share: z.number(),
      average_stars: z.number().nullable(),
      ratings_received: z.number().nullable(),
      peer_share: z.number().nullable(),
      final_share: z.number(),
      coefficient: z.number(),
      suggested_score: z.number().nullable(),
      warning: z.boolean(),
    })),
    low_rating_reasons: z.array(z.object({
      member_id: z.string().uuid(),
      stars: z.number(),
      comment: z.string(),
    })),
    final_scores: z.array(z.object({
      member_id: z.string().uuid(),
      suggested_score: z.number(),
      final_score: z.number(),
    })),
  }),
})

export type EvaluationViewApi = z.infer<typeof evaluationViewSchema>
export type EvaluationResultsApi = EvaluationViewApi['results']
export type RatingInputApi = { ratee_member_id: string; stars: number; comment: string | null }

const evaluationUrl = (projectId: string) => `${projectsUrl}/${encodeURIComponent(projectId)}/evaluation`

export function getEvaluationRequest(projectId: string): Promise<EvaluationViewApi> {
  return parseResponse(apiClient.get<unknown>(evaluationUrl(projectId)), evaluationViewSchema)
}

/** Open, reopen or extend for `closesInDays` days (closing 23:59 on the last day), or null for no deadline. */
export function openEvaluationRequest(projectId: string, closesInDays: number | null): Promise<EvaluationViewApi> {
  return parseResponse(
    apiClient.post<unknown>(`${evaluationUrl(projectId)}/open`, { closes_in_days: closesInDays }),
    evaluationViewSchema,
  )
}

export function unlockScoresRequest(projectId: string): Promise<EvaluationViewApi> {
  return parseResponse(apiClient.post<unknown>(`${evaluationUrl(projectId)}/unlock`), evaluationViewSchema)
}

export function closeEvaluationRequest(projectId: string): Promise<EvaluationViewApi> {
  return parseResponse(apiClient.post<unknown>(`${evaluationUrl(projectId)}/close`), evaluationViewSchema)
}

export function submitRatingsRequest(projectId: string, ratings: RatingInputApi[]): Promise<EvaluationViewApi> {
  return parseResponse(
    apiClient.post<unknown>(`${evaluationUrl(projectId)}/ratings`, { ratings }),
    evaluationViewSchema,
  )
}

export function setGroupGradeRequest(projectId: string, groupGrade: number): Promise<EvaluationViewApi> {
  return parseResponse(
    apiClient.patch<unknown>(`${evaluationUrl(projectId)}/grade`, { group_grade: groupGrade }),
    evaluationViewSchema,
  )
}

export function finalizeScoresRequest(
  projectId: string,
  scores: { member_id: string; final_score: number }[],
): Promise<EvaluationViewApi> {
  return parseResponse(
    apiClient.post<unknown>(`${evaluationUrl(projectId)}/finalize`, { scores }),
    evaluationViewSchema,
  )
}

export async function getTaskCommentsRequest(
  projectId: string,
  taskId: string,
): Promise<TaskCommentApi[]> {
  const result = await parseResponse(
    apiClient.get<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/comments`,
    ),
    taskCommentListResponseSchema,
  )
  return result.comments
}

export async function createTaskCommentRequest(
  projectId: string,
  taskId: string,
  content: string,
): Promise<TaskCommentApi> {
  const result = await parseResponse(
    apiClient.post<unknown>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/comments`,
      { content },
    ),
    taskCommentResponseSchema,
  )
  return result.comment
}

export async function getPresentationTemplatesRequest(): Promise<PresentationTemplateApi[]> {
  const result = await parseResponse(
    apiClient.get<unknown>(`${projectsUrl}/presentation-templates`),
    presentationTemplateListResponseSchema,
  )
  return result.templates
}

export async function exportProjectPresentationRequest(
  projectId: string,
  templateId: string,
): Promise<Blob> {
  try {
    const response = await apiClient.get<Blob>(
      `${projectsUrl}/${encodeURIComponent(projectId)}/presentation`,
      { params: { template: templateId }, responseType: 'blob' },
    )
    return response.data
  } catch (cause) {
    if (axios.isAxiosError(cause) && cause.response?.data instanceof Blob) {
      const errorBlob = cause.response.data
      if (errorBlob.type.includes('application/json')) {
        const parsedError = apiErrorSchema.safeParse(JSON.parse(await errorBlob.text()))
        if (parsedError.success) {
          throw new Error(parsedError.data.error.message, { cause })
        }
      }
    }
    throw cause
  }
}
