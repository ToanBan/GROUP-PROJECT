import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../utils/errors";
import { writeAuditLog } from "./audit-log.service";
import type { TaskDifficulty } from "./contribution-score";

const taskSummarySelection = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  difficulty: true,
  dueAt: true,
  assigneeMemberId: true,
  assignee: { select: { displayName: true } },
} satisfies Prisma.TaskSelect;

const projectSummarySelection = {
  id: true,
  name: true,
  course: true,
  endDate: true,
  status: true,
  members: {
    where: { status: "active" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      userId: true,
      memberType: true,
      displayName: true,
      role: true,
      status: true,
    },
  },
  tasks: {
    orderBy: { createdAt: "desc" },
    select: taskSummarySelection,
  },
  evaluation: { select: { status: true } },
} satisfies Prisma.ProjectSelect;

export type ProjectSummary = Prisma.ProjectGetPayload<{
  select: typeof projectSummarySelection;
}>;

export type TaskSummary = Prisma.TaskGetPayload<{
  select: typeof taskSummarySelection;
}>;

type CreateProjectInput = {
  createdByUserId: string;
  leaderName: string;
  leaderEmail: string | null;
  name: string;
  course: string;
  endDate: Date | null;
};

type UpdateProjectDeadlineInput = {
  projectId: string;
  actorUserId: string;
  endDate: Date | null;
};

type CreateTaskInput = {
  projectId: string;
  actorUserId: string;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high";
  difficulty: TaskDifficulty;
  assigneeMemberId: string | null;
  dueAt: Date | null;
};

type UpdateTaskDifficultyInput = {
  projectId: string;
  taskId: string;
  actorUserId: string;
  difficulty: TaskDifficulty;
};

type UpdateTaskStatusInput = {
  projectId: string;
  taskId: string;
  actorUserId: string;
  status: "todo" | "in_progress" | "review" | "done";
};

export class ProjectService {
  constructor(private readonly prisma: PrismaClient) {}

  listProjectsForUser(userId: string) {
    return this.prisma.project.findMany({
      where: {
        members: {
          some: { userId, status: "active" },
        },
      },
      orderBy: { createdAt: "desc" },
      select: projectSummarySelection,
    });
  }

  createProject(input: CreateProjectInput) {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.create({
        data: {
          createdByUserId: input.createdByUserId,
          name: input.name,
          course: input.course,
          endDate: input.endDate,
          status: "active",
        },
        select: { id: true },
      });

      await transaction.projectMember.createMany({
        data: [{
          projectId: project.id,
          userId: input.createdByUserId,
          memberType: "registered",
          displayName: input.leaderName,
          email: input.leaderEmail,
          role: "leader",
          status: "active",
        }],
      });

      await writeAuditLog(transaction, {
        actorUserId: input.createdByUserId,
        actorName: input.leaderName,
        action: "project.created",
        entityType: "project",
        entityId: project.id,
        entityName: input.name,
        projectId: project.id,
        projectName: input.name,
      });

      return transaction.project.findUniqueOrThrow({
        where: { id: project.id },
        select: projectSummarySelection,
      });
    });
  }

  /** Leader-only. The deadline is optional: many teams only learn the exact date later. */
  updateProjectDeadline(input: UpdateProjectDeadlineInput) {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        select: { id: true, name: true, endDate: true },
      });
      if (!project) {
        throw new AppError(404, "project_not_found", "Project not found");
      }

      const actorMembership = await transaction.projectMember.findFirst({
        where: { projectId: input.projectId, userId: input.actorUserId, status: "active" },
        select: { displayName: true, role: true },
      });
      if (!actorMembership) {
        throw new AppError(403, "forbidden", "Only active project members can update the project");
      }
      if (actorMembership.role !== "leader") {
        throw new AppError(403, "forbidden", "Only the project leader can change the deadline");
      }

      const toDay = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
      if (toDay(project.endDate) !== toDay(input.endDate)) {
        await transaction.project.update({ where: { id: project.id }, data: { endDate: input.endDate } });
        await writeAuditLog(transaction, {
          actorUserId: input.actorUserId,
          actorName: actorMembership.displayName,
          action: "project.deadline_changed",
          entityType: "project",
          entityId: project.id,
          entityName: project.name,
          projectId: project.id,
          projectName: project.name,
          metadata: { fromDeadline: toDay(project.endDate), toDeadline: toDay(input.endDate) },
        });
      }

      return transaction.project.findUniqueOrThrow({
        where: { id: project.id },
        select: projectSummarySelection,
      });
    });
  }

  createTask(input: CreateTaskInput) {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        select: { id: true, name: true },
      });

      if (!project) {
        throw new AppError(404, "project_not_found", "Project not found");
      }

      const actorMembership = await transaction.projectMember.findFirst({
        where: {
          projectId: input.projectId,
          userId: input.actorUserId,
          status: "active",
        },
        select: { id: true, displayName: true },
      });

      if (!actorMembership) {
        throw new AppError(403, "forbidden", "Only active project members can create tasks");
      }

      if (input.assigneeMemberId) {
        const assigneeMembership = await transaction.projectMember.findFirst({
          where: {
            id: input.assigneeMemberId,
            projectId: input.projectId,
            status: "active",
          },
          select: { id: true },
        });

        if (!assigneeMembership) {
          throw new AppError(400, "invalid_assignee", "Assignee must be an active member of this project");
        }
      }

      const task = await transaction.task.create({
        data: {
          projectId: input.projectId,
          createdByMemberId: actorMembership.id,
          title: input.title,
          description: input.description,
          assigneeMemberId: input.assigneeMemberId,
          dueAt: input.dueAt,
          status: "todo",
          priority: input.priority,
          difficulty: input.difficulty,
        },
        select: taskSummarySelection,
      });

      await transaction.taskActivity.create({
        data: {
          projectId: input.projectId,
          taskId: task.id,
          actorMemberId: actorMembership.id,
          subjectMemberId: input.assigneeMemberId,
          action: "created",
          newValue: {
            title: input.title,
            description: input.description,
            priority: input.priority,
            difficulty: input.difficulty,
            assignee_member_id: input.assigneeMemberId,
            due_at: input.dueAt?.toISOString() ?? null,
          },
        },
      });

      await writeAuditLog(transaction, {
        actorUserId: input.actorUserId,
        actorName: actorMembership.displayName,
        action: "task.created",
        entityType: "task",
        entityId: task.id,
        entityName: task.title,
        projectId: input.projectId,
        projectName: project.name,
      });

      return task;
    });
  }

  updateTaskStatus(input: UpdateTaskStatusInput) {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        select: { id: true, name: true },
      });

      if (!project) {
        throw new AppError(404, "project_not_found", "Project not found");
      }

      const actorMembership = await transaction.projectMember.findFirst({
        where: {
          projectId: input.projectId,
          userId: input.actorUserId,
          status: "active",
        },
        select: { id: true, displayName: true, role: true },
      });

      if (!actorMembership) {
        throw new AppError(403, "forbidden", "Only active project members can update tasks");
      }

      const currentTask = await transaction.task.findFirst({
        where: { id: input.taskId, projectId: input.projectId },
        select: taskSummarySelection,
      });

      if (!currentTask) {
        throw new AppError(404, "task_not_found", "Task not found");
      }

      if (currentTask.status === input.status) {
        return currentTask;
      }

      // Completed tasks count toward contribution scores, so only the leader approves them
      // (members move finished work to "review") and only the leader can reopen them.
      if (actorMembership.role !== "leader" && (input.status === "done" || currentTask.status === "done")) {
        throw new AppError(403, "leader_approval_required", "Only the project leader can approve or reopen completed tasks");
      }

      const updatedTask = await transaction.task.update({
        where: { id: input.taskId },
        data: { status: input.status },
        select: taskSummarySelection,
      });

      await transaction.taskActivity.create({
        data: {
          projectId: input.projectId,
          taskId: input.taskId,
          actorMemberId: actorMembership.id,
          subjectMemberId: currentTask.assigneeMemberId,
          action: "status_changed",
          oldValue: { status: currentTask.status },
          newValue: { status: input.status },
        },
      });

      await writeAuditLog(transaction, {
        actorUserId: input.actorUserId,
        actorName: actorMembership.displayName,
        action: "task.status_changed",
        entityType: "task",
        entityId: updatedTask.id,
        entityName: updatedTask.title,
        projectId: input.projectId,
        projectName: project.name,
        metadata: {
          fromStatus: currentTask.status,
          toStatus: input.status,
        },
      });

      return updatedTask;
    });
  }

  /** Leader-only; locked once the task is done so finished work keeps the weight it was approved with. */
  updateTaskDifficulty(input: UpdateTaskDifficultyInput) {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        select: { id: true, name: true },
      });
      if (!project) {
        throw new AppError(404, "project_not_found", "Project not found");
      }

      const actorMembership = await transaction.projectMember.findFirst({
        where: { projectId: input.projectId, userId: input.actorUserId, status: "active" },
        select: { id: true, displayName: true, role: true },
      });
      if (!actorMembership || actorMembership.role !== "leader") {
        throw new AppError(403, "forbidden", "Only the project leader can change task difficulty");
      }

      const currentTask = await transaction.task.findFirst({
        where: { id: input.taskId, projectId: input.projectId },
        select: taskSummarySelection,
      });
      if (!currentTask) {
        throw new AppError(404, "task_not_found", "Task not found");
      }
      if (currentTask.difficulty === input.difficulty) {
        return currentTask;
      }
      if (currentTask.status === "done") {
        throw new AppError(409, "task_locked", "Difficulty cannot change after the task is completed");
      }

      const updatedTask = await transaction.task.update({
        where: { id: input.taskId },
        data: { difficulty: input.difficulty },
        select: taskSummarySelection,
      });

      await transaction.taskActivity.create({
        data: {
          projectId: input.projectId,
          taskId: input.taskId,
          actorMemberId: actorMembership.id,
          subjectMemberId: currentTask.assigneeMemberId,
          action: "difficulty_changed",
          oldValue: { difficulty: currentTask.difficulty },
          newValue: { difficulty: input.difficulty },
        },
      });

      await writeAuditLog(transaction, {
        actorUserId: input.actorUserId,
        actorName: actorMembership.displayName,
        action: "task.difficulty_changed",
        entityType: "task",
        entityId: updatedTask.id,
        entityName: updatedTask.title,
        projectId: input.projectId,
        projectName: project.name,
        metadata: { fromDifficulty: currentTask.difficulty, toDifficulty: input.difficulty },
      });

      return updatedTask;
    });
  }
}
