-- Remove portfolio memberships and convert the remaining member rows to
-- account-only scope. The guards make recovery safe if an earlier attempt
-- applied only part of the migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'members'
      AND column_name = 'parent_portfolio_id'
  ) THEN
    EXECUTE 'DELETE FROM "members" WHERE "parent_portfolio_id" IS NOT NULL';

    ALTER TABLE "members"
      DROP CONSTRAINT IF EXISTS "members_parent_check",
      DROP CONSTRAINT IF EXISTS "members_parent_portfolio_id_fkey";

    DROP INDEX IF EXISTS "members_parent_portfolio_id_idx";
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'members'
      AND column_name = 'parent_account_id'
  ) THEN
    ALTER TABLE "members"
      ALTER COLUMN "parent_account_id" SET NOT NULL;
    ALTER TABLE "members"
      RENAME COLUMN "parent_account_id" TO "parent_id";
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'members'
      AND column_name = 'parent_portfolio_id'
  ) THEN
    ALTER TABLE "members"
      DROP COLUMN "parent_portfolio_id";
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'members'::regclass
      AND conname = 'members_parent_account_id_fkey'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'members'::regclass
      AND conname = 'members_parent_id_fkey'
  ) THEN
    ALTER TABLE "members"
      RENAME CONSTRAINT "members_parent_account_id_fkey" TO "members_parent_id_fkey";
  END IF;

  IF to_regclass('members_parent_account_id_idx') IS NOT NULL
    AND to_regclass('members_parent_id_idx') IS NULL THEN
    ALTER INDEX "members_parent_account_id_idx"
      RENAME TO "members_parent_id_idx";
  END IF;
END $$;
