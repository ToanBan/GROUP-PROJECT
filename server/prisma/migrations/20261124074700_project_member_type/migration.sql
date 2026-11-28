ALTER TABLE "project_members"
    ADD COLUMN "member_type" TEXT;

UPDATE "project_members"
SET "member_type" = CASE
    WHEN "user_id" IS NULL THEN 'manual'
    ELSE 'registered'
END;

ALTER TABLE "project_members"
    ALTER COLUMN "member_type" SET NOT NULL,
    ADD CONSTRAINT "project_members_member_type_check"
        CHECK ("member_type" IN ('manual', 'registered')),
    ADD CONSTRAINT "project_members_member_type_user_id_check"
        CHECK (
            ("member_type" = 'manual' AND "user_id" IS NULL)
            OR ("member_type" = 'registered' AND "user_id" IS NOT NULL)
        );

ALTER TABLE "project_members"
    DROP CONSTRAINT "project_members_user_id_fkey",
    ADD CONSTRAINT "project_members_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE;
