import type { RequestHandler } from "express";
import { AppError } from "../utils/errors";
import type { TaskCommentPublisher } from "../models/task-comment";
import { TaskCommentService, type TaskCommentSummary } from "../services/task-comment.service";

function serializeComment(comment: TaskCommentSummary) {
  return {
    id: comment.id,
    project_id: comment.projectId,
    task_id: comment.taskId,
    author_member_id: comment.authorMemberId,
    author: { display_name: comment.authorMember.displayName },
    content: comment.content,
    created_at: comment.createdAt.toISOString(),
  };
}

export function createTaskCommentController(
  taskCommentService: TaskCommentService,
  publisher: TaskCommentPublisher,
) {
  return {
    list: (async (request, response) => {
      const user = request.authUser;
      const { projectId, taskId } = request.params;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }
      if (typeof projectId !== "string" || typeof taskId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and task IDs are required");
      }

      const comments = await taskCommentService.listComments({
        projectId,
        taskId,
        userId: user.id,
      });
      response.status(200).json({ comments: comments.map(serializeComment) });
    }) satisfies RequestHandler,

    create: (async (request, response) => {
      const user = request.authUser;
      const { projectId, taskId } = request.params;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }
      if (typeof projectId !== "string" || typeof taskId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and task IDs are required");
      }

      const comment = await taskCommentService.createComment({
        projectId,
        taskId,
        userId: user.id,
        content: request.body.content,
      });
      const responseComment = serializeComment(comment);
      publisher.publish(projectId, taskId, responseComment);
      response.status(201).json({ comment: responseComment });
    }) satisfies RequestHandler,
  };
}
