CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_by_user_id" UUID NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "projects_dates_check" CHECK (
        "start_date" IS NULL OR "end_date" IS NULL OR "end_date" >= "start_date"
    ),
    CONSTRAINT "projects_status_check" CHECK (
        "status" IN ('active', 'on_hold', 'completed', 'archived')
    )
);

CREATE TABLE "project_members" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID,
    "display_name" TEXT NOT NULL,
    "email" TEXT,
    "role" TEXT NOT NULL DEFAULT 'member',
    "status" TEXT NOT NULL DEFAULT 'active',
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_members_role_check" CHECK ("role" IN ('leader', 'member')),
    CONSTRAINT "project_members_leader_user_check" CHECK ("role" <> 'leader' OR "user_id" IS NOT NULL),
    CONSTRAINT "project_members_status_check" CHECK ("status" IN ('active', 'removed')),
    CONSTRAINT "project_members_removed_at_check" CHECK (
        ("status" = 'active' AND "removed_at" IS NULL)
        OR ("status" = 'removed' AND "removed_at" IS NOT NULL)
    )
);

CREATE TABLE "project_invitations" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "max_uses" INTEGER NOT NULL DEFAULT 1,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_invitations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_invitations_max_uses_check" CHECK ("max_uses" > 0),
    CONSTRAINT "project_invitations_used_count_check" CHECK (
        "used_count" >= 0 AND "used_count" <= "max_uses"
    )
);

CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "assignee_member_id" UUID,
    "created_by_member_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'todo',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "due_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tasks_status_check" CHECK ("status" IN ('todo', 'in_progress', 'review', 'done')),
    CONSTRAINT "tasks_priority_check" CHECK ("priority" IN ('low', 'medium', 'high'))
);

CREATE TABLE "task_comments" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "author_member_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "task_activities" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,
    "subject_member_id" UUID,
    "action" TEXT NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_activities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "project_member_claims" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "project_member_id" UUID NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "target_email" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "claimed_by_user_id" UUID,
    "claimed_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_member_claims_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "project_members_project_id_id_key"
    ON "project_members"("project_id", "id");
CREATE INDEX "projects_created_by_user_id_created_at_idx"
    ON "projects"("created_by_user_id", "created_at");
CREATE INDEX "project_members_user_id_status_idx"
    ON "project_members"("user_id", "status");
CREATE INDEX "project_members_project_id_status_role_idx"
    ON "project_members"("project_id", "status", "role");
CREATE UNIQUE INDEX "project_members_project_user_uq"
    ON "project_members"("project_id", "user_id")
    WHERE "user_id" IS NOT NULL;
CREATE UNIQUE INDEX "project_members_one_active_leader_uq"
    ON "project_members"("project_id")
    WHERE "role" = 'leader' AND "status" = 'active';
CREATE INDEX "project_members_project_email_lookup_idx"
    ON "project_members"("project_id", LOWER("email"))
    WHERE "email" IS NOT NULL;

CREATE UNIQUE INDEX "project_invitations_token_hash_key"
    ON "project_invitations"("token_hash");
CREATE INDEX "project_invitations_project_id_created_at_idx"
    ON "project_invitations"("project_id", "created_at");
CREATE INDEX "project_invitations_project_id_created_by_member_id_idx"
    ON "project_invitations"("project_id", "created_by_member_id");

CREATE UNIQUE INDEX "tasks_id_project_id_key"
    ON "tasks"("id", "project_id");
CREATE INDEX "tasks_project_id_status_due_at_idx"
    ON "tasks"("project_id", "status", "due_at");
CREATE INDEX "tasks_project_id_assignee_member_id_status_idx"
    ON "tasks"("project_id", "assignee_member_id", "status");
CREATE INDEX "tasks_project_id_created_by_member_id_idx"
    ON "tasks"("project_id", "created_by_member_id");

CREATE INDEX "task_comments_task_id_project_id_idx"
    ON "task_comments"("task_id", "project_id");
CREATE INDEX "task_comments_project_id_author_member_id_idx"
    ON "task_comments"("project_id", "author_member_id");
CREATE INDEX "task_comments_task_id_created_at_id_idx"
    ON "task_comments"("task_id", "created_at", "id");
CREATE INDEX "task_activities_task_id_project_id_idx"
    ON "task_activities"("task_id", "project_id");
CREATE INDEX "task_activities_project_id_actor_member_id_idx"
    ON "task_activities"("project_id", "actor_member_id");
CREATE INDEX "task_activities_project_id_subject_member_id_idx"
    ON "task_activities"("project_id", "subject_member_id");
CREATE INDEX "task_activities_task_id_created_at_id_idx"
    ON "task_activities"("task_id", "created_at", "id");

CREATE UNIQUE INDEX "project_member_claims_token_hash_key"
    ON "project_member_claims"("token_hash");
CREATE INDEX "project_member_claims_project_id_project_member_id_idx"
    ON "project_member_claims"("project_id", "project_member_id");
CREATE INDEX "project_member_claims_project_id_created_by_member_id_idx"
    ON "project_member_claims"("project_id", "created_by_member_id");
CREATE INDEX "project_member_claims_project_member_id_created_at_idx"
    ON "project_member_claims"("project_member_id", "created_at");
CREATE UNIQUE INDEX "project_member_claims_open_uq"
    ON "project_member_claims"("project_member_id")
    WHERE "claimed_at" IS NULL AND "revoked_at" IS NULL;

ALTER TABLE "projects"
    ADD CONSTRAINT "projects_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "project_members"
    ADD CONSTRAINT "project_members_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "project_members_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "project_invitations"
    ADD CONSTRAINT "project_invitations_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "project_invitations_project_id_created_by_member_id_fkey"
    FOREIGN KEY ("project_id", "created_by_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "tasks_project_id_assignee_member_id_fkey"
    FOREIGN KEY ("project_id", "assignee_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "tasks_project_id_created_by_member_id_fkey"
    FOREIGN KEY ("project_id", "created_by_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "task_comments"
    ADD CONSTRAINT "task_comments_task_id_project_id_fkey"
    FOREIGN KEY ("task_id", "project_id") REFERENCES "tasks"("id", "project_id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "task_comments_project_id_author_member_id_fkey"
    FOREIGN KEY ("project_id", "author_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "task_activities"
    ADD CONSTRAINT "task_activities_task_id_project_id_fkey"
    FOREIGN KEY ("task_id", "project_id") REFERENCES "tasks"("id", "project_id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "task_activities_project_id_actor_member_id_fkey"
    FOREIGN KEY ("project_id", "actor_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "task_activities_project_id_subject_member_id_fkey"
    FOREIGN KEY ("project_id", "subject_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "project_member_claims"
    ADD CONSTRAINT "project_member_claims_project_id_project_member_id_fkey"
    FOREIGN KEY ("project_id", "project_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "project_member_claims_project_id_created_by_member_id_fkey"
    FOREIGN KEY ("project_id", "created_by_member_id")
    REFERENCES "project_members"("project_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "project_member_claims_claimed_by_user_id_fkey"
    FOREIGN KEY ("claimed_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
