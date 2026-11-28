CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_type" TEXT NOT NULL DEFAULT 'user',
    "actor_name" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "entity_name" TEXT,
    "project_id" UUID,
    "project_name" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_logs_actor_type_check"
        CHECK ("actor_type" IN ('user', 'admin', 'system'))
);

INSERT INTO "audit_logs" (
    "id",
    "actor_user_id",
    "actor_type",
    "actor_name",
    "action",
    "entity_type",
    "entity_id",
    "entity_name",
    "project_id",
    "project_name",
    "metadata",
    "created_at"
)
SELECT
    activity."id",
    actor."user_id",
    'user',
    actor."display_name",
    CASE activity."action"
        WHEN 'created' THEN 'task.created'
        WHEN 'status_changed' THEN 'task.status_changed'
        ELSE 'task.' || activity."action"
    END,
    'task',
    task."id",
    task."title",
    project."id",
    project."name",
    CASE
        WHEN activity."action" = 'status_changed' THEN jsonb_strip_nulls(jsonb_build_object(
            'fromStatus', activity."old_value" ->> 'status',
            'toStatus', activity."new_value" ->> 'status'
        ))
        ELSE '{}'::jsonb
    END,
    activity."created_at"
FROM "task_activities" AS activity
JOIN "project_members" AS actor
  ON actor."id" = activity."actor_member_id"
 AND actor."project_id" = activity."project_id"
JOIN "tasks" AS task
  ON task."id" = activity."task_id"
 AND task."project_id" = activity."project_id"
JOIN "projects" AS project
  ON project."id" = activity."project_id";

CREATE INDEX "audit_logs_created_at_id_idx"
    ON "audit_logs"("created_at", "id");
CREATE INDEX "audit_logs_action_created_at_idx"
    ON "audit_logs"("action", "created_at");
CREATE INDEX "audit_logs_actor_user_id_created_at_idx"
    ON "audit_logs"("actor_user_id", "created_at");
CREATE INDEX "audit_logs_project_id_created_at_idx"
    ON "audit_logs"("project_id", "created_at");

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
