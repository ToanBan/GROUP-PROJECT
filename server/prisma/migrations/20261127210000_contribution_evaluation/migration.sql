-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "difficulty" TEXT NOT NULL DEFAULT 'medium';

-- CreateTable
CREATE TABLE "project_evaluations" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closes_at" TIMESTAMPTZ(6) NOT NULL,
    "closed_at" TIMESTAMPTZ(6),
    "group_grade" DECIMAL(4,2),
    "finalized_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "project_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "peer_ratings" (
    "id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "rater_member_id" UUID NOT NULL,
    "ratee_member_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "peer_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_scores" (
    "id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "suggested_score" DECIMAL(4,2) NOT NULL,
    "final_score" DECIMAL(4,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_evaluations_project_id_key" ON "project_evaluations"("project_id");

-- CreateIndex
CREATE INDEX "peer_ratings_evaluation_id_ratee_member_id_idx" ON "peer_ratings"("evaluation_id", "ratee_member_id");

-- CreateIndex
CREATE INDEX "peer_ratings_project_id_rater_member_id_idx" ON "peer_ratings"("project_id", "rater_member_id");

-- CreateIndex
CREATE INDEX "peer_ratings_project_id_ratee_member_id_idx" ON "peer_ratings"("project_id", "ratee_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "peer_ratings_evaluation_id_rater_member_id_ratee_member_id_key" ON "peer_ratings"("evaluation_id", "rater_member_id", "ratee_member_id");

-- CreateIndex
CREATE INDEX "member_scores_project_id_member_id_idx" ON "member_scores"("project_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "member_scores_evaluation_id_member_id_key" ON "member_scores"("evaluation_id", "member_id");

-- AddForeignKey
ALTER TABLE "project_evaluations" ADD CONSTRAINT "project_evaluations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "project_evaluations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_project_id_rater_member_id_fkey" FOREIGN KEY ("project_id", "rater_member_id") REFERENCES "project_members"("project_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_project_id_ratee_member_id_fkey" FOREIGN KEY ("project_id", "ratee_member_id") REFERENCES "project_members"("project_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_scores" ADD CONSTRAINT "member_scores_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "project_evaluations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_scores" ADD CONSTRAINT "member_scores_project_id_member_id_fkey" FOREIGN KEY ("project_id", "member_id") REFERENCES "project_members"("project_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Value checks (same convention as the other tables)
ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_difficulty_check"
    CHECK ("difficulty" IN ('easy', 'medium', 'hard', 'very_hard'));

ALTER TABLE "project_evaluations"
    ADD CONSTRAINT "project_evaluations_status_check"
    CHECK ("status" IN ('open', 'closed', 'finalized')),
    ADD CONSTRAINT "project_evaluations_group_grade_check"
    CHECK ("group_grade" IS NULL OR ("group_grade" >= 0 AND "group_grade" <= 10));

ALTER TABLE "peer_ratings"
    ADD CONSTRAINT "peer_ratings_stars_check" CHECK ("stars" BETWEEN 1 AND 5),
    ADD CONSTRAINT "peer_ratings_not_self_check" CHECK ("rater_member_id" <> "ratee_member_id");

ALTER TABLE "member_scores"
    ADD CONSTRAINT "member_scores_suggested_score_check" CHECK ("suggested_score" >= 0 AND "suggested_score" <= 10),
    ADD CONSTRAINT "member_scores_final_score_check" CHECK ("final_score" >= 0 AND "final_score" <= 10);
