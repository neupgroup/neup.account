-- Member accounts must have an individual profile. Remove memberships that
-- cannot satisfy the new foreign key; dependent access rows cascade with them.
DELETE FROM "members" AS member
WHERE NOT EXISTS (
  SELECT 1
  FROM "account_individual" AS individual
  WHERE individual."accountId" = member."account_id"
);

ALTER TABLE "members"
  DROP CONSTRAINT IF EXISTS "members_account_id_fkey";

ALTER TABLE "members"
  ADD CONSTRAINT "members_account_id_fkey"
  FOREIGN KEY ("account_id")
  REFERENCES "account_individual"("accountId")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "groups"
  DROP CONSTRAINT IF EXISTS "groups_account_id_key";
DROP INDEX IF EXISTS "groups_account_id_idx";

DROP TRIGGER IF EXISTS "accounts_ensure_group_trigger" ON "accounts";
DROP FUNCTION IF EXISTS ensure_account_group();

ALTER TABLE "groups"
  DROP COLUMN IF EXISTS "account_id";
