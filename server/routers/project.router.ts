import { z } from "zod";
import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config/env";
import { createProjectController } from "../controllers/project.controller";
import { createPresentationController } from "../controllers/presentation.controller";
import { createTaskCommentController } from "../controllers/task-comment.controller";
import { createEvaluationController } from "../controllers/evaluation.controller";
import { createAuthMiddleware, createSameOriginMiddleware } from "../middlewares/auth.middleware";
import type { TaskCommentPublisher } from "../models/task-comment";
import { ProjectService } from "../services/project.service";
import { TaskCommentService } from "../services/task-comment.service";
import { PresentationService } from "../services/presentation.service";
import { EvaluationService } from "../services/evaluation.service";
import { AppError } from "../utils/errors";

const projectParamsSchema = z.object({
  projectId: z.string().uuid(),
});

const taskParamsSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid(),
});

const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  course: z.string().trim().min(1).max(120),
  // Optional: the deadline can be added or changed later by the leader.
  end_date: z.iso.date().nullable().default(null),
}).strict();

const updateProjectDeadlineSchema = z.object({
  end_date: z.iso.date().nullable(),
}).strict();

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullable().default(null),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  difficulty: z.enum(["easy", "medium", "hard", "very_hard"]).default("medium"),
  assignee_member_id: z.string().uuid().nullable().default(null),
  due_at: z.iso.date().nullable().default(null),
}).strict();

const updateTaskStatusSchema = z.object({
  status: z.enum(["todo", "in_progress", "review", "done"]),
}).strict();

const updateTaskDifficultySchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard", "very_hard"]),
}).strict();

const createTaskCommentSchema = z.object({
  content: z.string().trim().min(1).max(5000),
}).strict();

// Grades and scores: 0–10 with at most two decimals.
// (tolerance: 7.3 * 100 is 729.9999… in floating point)
const scoreSchema = z.number().min(0).max(10).refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6);

// Number of days the evaluation stays open (closing 23:59 on the last day), or null for no deadline.
const openEvaluationSchema = z.object({
  closes_in_days: z.number().int().min(1).max(30).nullable().default(3),
}).strict();

const submitRatingsSchema = z.object({
  ratings: z.array(z.object({
    ratee_member_id: z.string().uuid(),
    stars: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).nullable().default(null),
  }).strict()).max(50),
}).strict();

const setGroupGradeSchema = z.object({
  group_grade: scoreSchema,
}).strict();

const finalizeScoresSchema = z.object({
  scores: z.array(z.object({
    member_id: z.string().uuid(),
    final_score: scoreSchema,
  }).strict()).min(1).max(50),
}).strict();

/** Validates :projectId and (optionally) the body with the given schema. */
function validateProjectBody(schema: z.ZodType | null, message: string): RequestHandler {
  return (request, _response, next) => {
    const paramsResult = projectParamsSchema.safeParse(request.params);
    const bodyResult = schema ? schema.safeParse(request.body ?? {}) : null;
    if (!paramsResult.success || (bodyResult && !bodyResult.success)) {
      next(new AppError(400, "invalid_request", message));
      return;
    }
    if (bodyResult) request.body = bodyResult.data;
    next();
  };
}

const validateTaskParams: RequestHandler = (request, _response, next) => {
  const result = taskParamsSchema.safeParse(request.params);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "Valid project and task IDs are required"));
    return;
  }
  next();
};

const validateProjectParams: RequestHandler = (request, _response, next) => {
  const result = projectParamsSchema.safeParse(request.params);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "A valid project ID is required"));
    return;
  }
  next();
};

const validateCreateTaskComment: RequestHandler = (request, _response, next) => {
  const paramsResult = taskParamsSchema.safeParse(request.params);
  const bodyResult = createTaskCommentSchema.safeParse(request.body);

  if (!paramsResult.success || !bodyResult.success) {
    next(new AppError(400, "invalid_request", "Valid task IDs and comment content are required"));
    return;
  }

  request.body = bodyResult.data;
  next();
};

const validateCreateProject: RequestHandler = (request, _response, next) => {
  const result = createProjectSchema.safeParse(request.body);
  if (!result.success) {
    next(new AppError(400, "invalid_request", "Valid project details are required"));
    return;
  }

  request.body = result.data;
  next();
};

const validateCreateTask: RequestHandler = (request, _response, next) => {
  const paramsResult = projectParamsSchema.safeParse(request.params);
  const bodyResult = createTaskSchema.safeParse(request.body);

  if (!paramsResult.success || !bodyResult.success) {
    next(new AppError(400, "invalid_request", "Valid project ID and task details are required"));
    return;
  }

  request.body = bodyResult.data;
  next();
};

const validateUpdateTaskStatus: RequestHandler = (request, _response, next) => {
  const paramsResult = taskParamsSchema.safeParse(request.params);
  const bodyResult = updateTaskStatusSchema.safeParse(request.body);

  if (!paramsResult.success || !bodyResult.success) {
    next(new AppError(400, "invalid_request", "Valid task IDs and status are required"));
    return;
  }

  request.body = bodyResult.data;
  next();
};

const validateUpdateTaskDifficulty: RequestHandler = (request, _response, next) => {
  const paramsResult = taskParamsSchema.safeParse(request.params);
  const bodyResult = updateTaskDifficultySchema.safeParse(request.body);

  if (!paramsResult.success || !bodyResult.success) {
    next(new AppError(400, "invalid_request", "Valid task IDs and difficulty are required"));
    return;
  }

  request.body = bodyResult.data;
  next();
};

export function createProjectRouter(
  prisma: PrismaClient,
  config: AppConfig,
  taskCommentPublisher: TaskCommentPublisher,
): Router {
  const router = Router();
  const controller = createProjectController(new ProjectService(prisma));
  const taskCommentController = createTaskCommentController(
    new TaskCommentService(prisma),
    taskCommentPublisher,
  );
  const presentationController = createPresentationController(new PresentationService(prisma));
  const evaluationController = createEvaluationController(new EvaluationService(prisma));
  const requireAuth = createAuthMiddleware(prisma, config);
  const requireSameOrigin = createSameOriginMiddleware(config);

  router.get("/", requireAuth, controller.listMine);
  router.get("/presentation-templates", requireAuth, presentationController.listTemplates);
  router.get(
    "/:projectId/presentation",
    requireAuth,
    validateProjectParams,
    presentationController.exportProject,
  );
  router.post("/", requireSameOrigin, requireAuth, validateCreateProject, controller.create);
  router.patch(
    "/:projectId/deadline",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(updateProjectDeadlineSchema, "A valid deadline (or null) is required"),
    controller.updateDeadline,
  );
  router.post(
    "/:projectId/tasks",
    requireSameOrigin,
    requireAuth,
    validateCreateTask,
    controller.createTask,
  );
  router.patch(
    "/:projectId/tasks/:taskId/status",
    requireSameOrigin,
    requireAuth,
    validateUpdateTaskStatus,
    controller.updateTaskStatus,
  );
  router.patch(
    "/:projectId/tasks/:taskId/difficulty",
    requireSameOrigin,
    requireAuth,
    validateUpdateTaskDifficulty,
    controller.updateTaskDifficulty,
  );
  router.get(
    "/:projectId/tasks/:taskId/comments",
    requireAuth,
    validateTaskParams,
    taskCommentController.list,
  );
  router.post(
    "/:projectId/tasks/:taskId/comments",
    requireSameOrigin,
    requireAuth,
    validateCreateTaskComment,
    taskCommentController.create,
  );

  // End-of-project contribution evaluation
  router.get("/:projectId/evaluation", requireAuth, validateProjectParams, evaluationController.get);
  router.post(
    "/:projectId/evaluation/open",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(openEvaluationSchema, "The evaluation can stay open 1–30 days, or without a deadline"),
    evaluationController.open,
  );
  router.post(
    "/:projectId/evaluation/close",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(null, "A valid project ID is required"),
    evaluationController.close,
  );
  router.post(
    "/:projectId/evaluation/ratings",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(submitRatingsSchema, "Valid ratings are required"),
    evaluationController.submitRatings,
  );
  router.patch(
    "/:projectId/evaluation/grade",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(setGroupGradeSchema, "A group grade between 0 and 10 is required"),
    evaluationController.setGrade,
  );
  router.post(
    "/:projectId/evaluation/unlock",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(null, "A valid project ID is required"),
    evaluationController.unlock,
  );
  router.post(
    "/:projectId/evaluation/finalize",
    requireSameOrigin,
    requireAuth,
    validateProjectBody(finalizeScoresSchema, "Valid final scores between 0 and 10 are required"),
    evaluationController.finalize,
  );
  return router;
}
