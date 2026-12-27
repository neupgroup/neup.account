ALTER TABLE "access"
  DROP CONSTRAINT IF EXISTS "access_parent_id_account_id_fkey";

DROP INDEX IF EXISTS "access_account_id_idx";

ALTER TABLE "access"
  DROP COLUMN "account_id";
