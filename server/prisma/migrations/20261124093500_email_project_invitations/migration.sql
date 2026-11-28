DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "projects" AS project
        WHERE NOT EXISTS (
            SELECT 1
            FROM "project_members" AS member
            WHERE member."project_id" = project."id"
              AND member."role" = 'leader'
              AND member."status" = 'active'
        )
    ) THEN
        RAISE EXCEPTION
            'Cannot apply registered-member migration: every project must have an active leader; no rows were changed';
    END IF;
END $$;

ALTER TABLE "project_invitations"
    ADD COLUMN "email" TEXT,
    ADD COLUMN "status" TEXT NOT NULL DEFAULT 'revoked',
    ADD COLUMN "email_status" TEXT NOT NULL DEFAULT 'failed',
    ADD COLUMN "accepted_at" TIMESTAMPTZ(6),
    ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "project_invitations"
SET "revoked_at" = COALESCE("revoked_at", "created_at");

ALTER TABLE "project_invitations"
    ALTER COLUMN "updated_at" DROP DEFAULT,
    ADD CONSTRAINT "project_invitations_status_check"
        CHECK ("status" IN ('pending', 'accepted', 'revoked', 'expired')),
    ADD CONSTRAINT "project_invitations_email_status_check"
        CHECK ("email_status" IN ('queued', 'sent', 'failed'));

CREATE UNIQUE INDEX "project_invitations_project_email_pending_uq"
    ON "project_invitations"("project_id", LOWER("email"))
    WHERE "status" = 'pending' AND "email" IS NOT NULL;

CREATE TABLE "email_outbox" (
    "id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "token_ciphertext" TEXT,
    "token_iv" VARCHAR(24),
    "token_auth_tag" VARCHAR(24),
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "publish_attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "processed_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "email_outbox_status_check"
        CHECK ("status" IN ('pending', 'publishing', 'published', 'processing', 'sent', 'failed', 'cancelled')),
    CONSTRAINT "email_outbox_attempts_check"
        CHECK ("attempts" >= 0 AND "publish_attempts" >= 0),
    CONSTRAINT "email_outbox_encrypted_token_check"
        CHECK (
            ("token_ciphertext" IS NULL AND "token_iv" IS NULL AND "token_auth_tag" IS NULL)
            OR ("token_ciphertext" IS NOT NULL AND "token_iv" IS NOT NULL AND "token_auth_tag" IS NOT NULL)
        )
);

CREATE INDEX "email_outbox_status_available_at_idx"
    ON "email_outbox"("status", "available_at");
CREATE INDEX "email_outbox_invitation_id_created_at_idx"
    ON "email_outbox"("invitation_id", "created_at");

ALTER TABLE "email_outbox"
    ADD CONSTRAINT "email_outbox_invitation_id_fkey"
    FOREIGN KEY ("invitation_id") REFERENCES "project_invitations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

