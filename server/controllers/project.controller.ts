import type { RequestHandler } from "express";
import { AppError } from "../utils/errors";
import { ProjectService, type ProjectSummary, type TaskSummary } from "../services/project.service";

function serializeTask(task: TaskSummary) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    difficulty: task.difficulty,
    due_at: task.dueAt?.toISOString() ?? null,
    assignee_member_id: task.assigneeMemberId,
    assignee: task.assignee ? { display_name: task.assignee.displayName } : null,
  };
}

function serializeProject(project: ProjectSummary) {
  return {
    id: project.id,
    name: project.name,
    course: project.course,
    end_date: project.endDate?.toISOString().slice(0, 10) ?? null,
    status: project.status,
    evaluation_status: project.evaluation?.status ?? null,
    members: project.members.map((member) => ({
      id: member.id,
      user_id: member.userId,
      member_type: member.memberType,
      display_name: member.displayName,
      role: member.role,
      status: member.status,
    })),
    tasks: project.tasks.map(serializeTask),
  };
}

export function createProjectController(projectService: ProjectService) {
  return {
    listMine: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projects = await projectService.listProjectsForUser(user.id);
      response.status(200).json({ projects: projects.map(serializeProject) });
    }) satisfies RequestHandler,

    create: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const project = await projectService.createProject({
        createdByUserId: user.id,
        leaderName: user.fullName,
        leaderEmail: user.email,
        name: request.body.name,
        course: request.body.course,
        endDate: request.body.end_date ? new Date(`${request.body.end_date}T00:00:00.000Z`) : null,
      });

      response.status(201).json({ project: serializeProject(project) });
    }) satisfies RequestHandler,

    updateDeadline: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projectId = request.params.projectId;
      if (typeof projectId !== "string") {
        throw new AppError(400, "invalid_request", "A valid project ID is required");
      }

      const project = await projectService.updateProjectDeadline({
        projectId,
        actorUserId: user.id,
        endDate: request.body.end_date ? new Date(`${request.body.end_date}T00:00:00.000Z`) : null,
      });

      response.status(200).json({ project: serializeProject(project) });
    }) satisfies RequestHandler,

    createTask: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projectId = request.params.projectId;
      if (typeof projectId !== "string") {
        throw new AppError(400, "invalid_request", "A valid project ID is required");
      }

      const task = await projectService.createTask({
        projectId,
        actorUserId: user.id,
        title: request.body.title,
        description: request.body.description,
        priority: request.body.priority,
        difficulty: request.body.difficulty,
        assigneeMemberId: request.body.assignee_member_id,
        dueAt: request.body.due_at
          ? new Date(`${request.body.due_at}T00:00:00.000Z`)
          : null,
      });

      response.status(201).json({ task: serializeTask(task) });
    }) satisfies RequestHandler,

    updateTaskStatus: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const { projectId, taskId } = request.params;
      if (typeof projectId !== "string" || typeof taskId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and task IDs are required");
      }

      const task = await projectService.updateTaskStatus({
        projectId,
        taskId,
        actorUserId: user.id,
        status: request.body.status,
      });

      response.status(200).json({ task: serializeTask(task) });
    }) satisfies RequestHandler,

    updateTaskDifficulty: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const { projectId, taskId } = request.params;
      if (typeof projectId !== "string" || typeof taskId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and task IDs are required");
      }

      const task = await projectService.updateTaskDifficulty({
        projectId,
        taskId,
        actorUserId: user.id,
        difficulty: request.body.difficulty,
      });

      response.status(200).json({ task: serializeTask(task) });
    }) satisfies RequestHandler,
  };
}
