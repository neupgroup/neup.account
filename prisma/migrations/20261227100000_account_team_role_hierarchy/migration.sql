-- Convert legacy team roles to the account role hierarchy.
-- If a prior attempt stopped before the role conversion, restore its partial DDL state first.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'member_role_old') THEN
    ALTER TABLE "members" DROP COLUMN IF EXISTS "role_new";
    DROP TYPE IF EXISTS "member_role";
    ALTER TYPE "member_role_old" RENAME TO "member_role";
  END IF;
END $$;

ALTER TYPE "member_role" RENAME TO "member_role_old";
CREATE TYPE "member_role" AS ENUM ('self', 'owner', 'guardian', 'manager', 'assistant', 'dependent');

ALTER TABLE "members" ADD COLUMN "role_new" TEXT;
UPDATE "members" m
SET "role_new" = CASE
  WHEN m."role"::text = 'manager' THEN 'manager'
  WHEN m."role"::text = 'owner' AND m."parent_id" = m."account_id"
    AND EXISTS (SELECT 1 FROM "accounts" a WHERE a."id" = m."account_id" AND a."accountType" = 'individual') THEN 'self'
  WHEN m."role"::text = 'owner' AND m."parent_id" = m."account_id"
    AND EXISTS (SELECT 1 FROM "accounts" a WHERE a."id" = m."account_id" AND a."accountType" = 'dependent') THEN 'dependent'
  WHEN m."role"::text = 'owner' THEN 'owner'
  WHEN m."role"::text = 'member' AND EXISTS (
    SELECT 1 FROM "access" a WHERE a."parent_id" = m."parent_id"
      AND a."member_account_id" = m."account_id" AND a."role_id" = 'account.guardian'
  ) THEN 'guardian'
  WHEN m."role"::text = 'member' THEN 'assistant'
  ELSE 'assistant'
END;

ALTER TABLE "members"
  ALTER COLUMN "role" TYPE "member_role"
  USING "role_new"::"member_role";

ALTER TABLE "members" DROP COLUMN "role_new";

DROP TYPE "member_role_old";

CREATE UNIQUE INDEX "members_single_primary_role_per_parent"
  ON "members"("parent_id")
  WHERE "role" IN ('self', 'owner', 'guardian');
