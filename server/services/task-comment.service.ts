import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../utils/errors";
import { writeAuditLog } from "./audit-log.service";

const taskCommentSelection = {
  id: true,
  projectId: true,
  taskId: true,
  authorMemberId: true,
  content: true,
  createdAt: true,
  authorMember: { select: { displayName: true } },
} satisfies Prisma.TaskCommentSelect;

export type TaskCommentSummary = Prisma.TaskCommentGetPayload<{
  select: typeof taskCommentSelection;
}>;

type TaskCommentInput = {
  projectId: string;
  taskId: string;
  userId: string;
};

type CreateTaskCommentInput = TaskCommentInput & {
  content: string;
};

export class TaskCommentService {
  constructor(private readonly prisma: PrismaClient) {}

  async listComments(input: TaskCommentInput): Promise<TaskCommentSummary[]> {
    return this.prisma.$transaction(async (transaction) => {
      await this.requireTaskMembership(transaction, input);
      return transaction.taskComment.findMany({
        where: { projectId: input.projectId, taskId: input.taskId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: taskCommentSelection,
      });
    });
  }

  async createComment(input: CreateTaskCommentInput): Promise<TaskCommentSummary> {
    return this.prisma.$transaction(async (transaction) => {
      const membership = await this.requireTaskMembership(transaction, input);
      const comment = await transaction.taskComment.create({
        data: {
          projectId: input.projectId,
          taskId: input.taskId,
          authorMemberId: membership.id,
          content: input.content,
        },
        select: taskCommentSelection,
      });
      await writeAuditLog(transaction, {
        actorUserId: input.userId,
        actorName: membership.displayName,
        action: "task.comment.created",
        entityType: "task_comment",
        entityId: comment.id,
        entityName: membership.taskTitle,
        projectId: input.projectId,
        projectName: membership.projectName,
        metadata: { taskId: input.taskId },
      });
      return comment;
    });
  }

  async authorizeTaskAccess(input: TaskCommentInput): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await this.requireTaskMembership(transaction, input);
    });
  }

  private async requireTaskMembership(
    transaction: Prisma.TransactionClient,
    input: TaskCommentInput,
  ): Promise<{ id: string; displayName: string; taskTitle: string; projectName: string }> {
    const membership = await transaction.projectMember.findFirst({
      where: {
        projectId: input.projectId,
        userId: input.userId,
        status: "active",
      },
      select: { id: true, displayName: true },
    });

    if (!membership) {
      throw new AppError(403, "forbidden", "Only active project members can access task comments");
    }

    const task = await transaction.task.findFirst({
      where: { id: input.taskId, projectId: input.projectId },
      select: {
        id: true,
        title: true,
        project: { select: { name: true } },
      },
    });

    if (!task) {
      throw new AppError(404, "task_not_found", "Task not found");
    }

    return {
      ...membership,
      taskTitle: task.title,
      projectName: task.project.name,
    };
  }
}
