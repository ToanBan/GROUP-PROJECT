-- Evaluation timing is decided by the leader: it may stay unopened ("pending", e.g. with only the
-- group grade entered) and may stay open without a deadline until the leader closes it.
ALTER TABLE "project_evaluations"
    ALTER COLUMN "status" SET DEFAULT 'pending',
    ALTER COLUMN "opened_at" DROP NOT NULL,
    ALTER COLUMN "opened_at" DROP DEFAULT,
    ALTER COLUMN "closes_at" DROP NOT NULL;

ALTER TABLE "project_evaluations"
    DROP CONSTRAINT "project_evaluations_status_check",
    ADD CONSTRAINT "project_evaluations_status_check"
    CHECK ("status" IN ('pending', 'open', 'closed', 'finalized'));
