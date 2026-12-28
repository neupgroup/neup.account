-- Application grants in the legacy access field are intentionally discarded.
-- Run the temporary cleanup:application-assets script before applying this migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "assets"
    WHERE "asset_application_id" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Application assets remain; run cleanup:application-assets before dropping asset_application_id';
  END IF;

END $$;

ALTER TABLE "access"
  DROP CONSTRAINT "access_parent_id_asset_id_application_id_fkey";
DROP INDEX "access_asset_application_id_idx";
ALTER TABLE "access"
  DROP COLUMN "asset_application_id";

ALTER TABLE "assets"
  DROP CONSTRAINT "assets_parent_asset_check",
  DROP CONSTRAINT "assets_parent_id_id_asset_application_id_key",
  DROP CONSTRAINT "assets_asset_application_id_fkey";
DROP INDEX "assets_asset_application_id_idx";

ALTER TABLE "assets"
  DROP COLUMN "asset_application_id";

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_asset_check" CHECK (
    ("asset_account_id" IS NOT NULL AND "asset_connection_id" IS NULL)
    OR ("asset_account_id" IS NULL AND "asset_connection_id" IS NOT NULL)
  );
