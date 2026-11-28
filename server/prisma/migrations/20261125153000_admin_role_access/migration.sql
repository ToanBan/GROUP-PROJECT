ALTER TABLE "users"
    ADD COLUMN "role" TEXT NOT NULL DEFAULT 'user';

ALTER TABLE "users"
    ADD CONSTRAINT "users_role_check"
    CHECK ("role" IN ('user', 'admin'));

UPDATE "users"
SET "role" = 'admin'
WHERE lower("email") = 'letoanban260104@gmail.com';
