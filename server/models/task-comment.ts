export type TaskCommentEvent = {
  id: string;
  project_id: string;
  task_id: string;
  author_member_id: string;
  author: { display_name: string };
  content: string;
  created_at: string;
};

export type TaskCommentPublisher = {
  publish(projectId: string, taskId: string, comment: TaskCommentEvent): void;
};
