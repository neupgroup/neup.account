-- Account-target grants are now represented by account_access.
DELETE FROM "access"
WHERE "asset_account_id" IS NOT NULL;

ALTER TABLE "access"
  DROP CONSTRAINT IF EXISTS "access_parent_id_asset_id_account_id_fkey";

DROP INDEX IF EXISTS "access_asset_account_id_idx";

ALTER TABLE "access"
  DROP COLUMN "asset_account_id";
