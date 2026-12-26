-- Re-scope access member and asset references to the same owning account.
-- Invalid legacy access rows are removed as authorized by the user.

ALTER TABLE "access"
  ADD COLUMN "member_account_id" TEXT;

-- Preserve the former account identifier before member_id is changed to a member row ID.
UPDATE "access"
SET "member_account_id" = "member_id";

-- Remove rows whose parent, membership, or asset-child values do not agree.
DELETE FROM "access" AS access_row
WHERE NOT EXISTS (
    SELECT 1
    FROM "members" AS member_row
    WHERE member_row."id" = access_row."account_id"
      AND member_row."parent_id" = access_row."parent_id"
      AND member_row."account_id" = access_row."member_account_id"
  )
  OR NOT EXISTS (
    SELECT 1
    FROM "assets" AS asset_row
    WHERE asset_row."id" = access_row."asset_id"
      AND asset_row."parent_id" = access_row."parent_id"
      AND asset_row."child_account_id" IS NOT DISTINCT FROM access_row."asset_account_id"
      AND asset_row."child_application_id" IS NOT DISTINCT FROM access_row."asset_application_id"
      AND asset_row."child_connection_id" IS NOT DISTINCT FROM access_row."asset_connection_id"
  );

ALTER TABLE "access"
  DROP CONSTRAINT "access_member_id_fkey",
  DROP CONSTRAINT "access_parent_id_member_id_fkey",
  DROP CONSTRAINT "access_asset_application_id_fkey",
  DROP CONSTRAINT "access_asset_account_id_fkey",
  DROP CONSTRAINT "access_asset_connection_id_fkey";

-- Keep the original membership key and also make member_id the requested members.id reference.
UPDATE "access"
SET "member_id" = "account_id";

ALTER TABLE "access"
  ALTER COLUMN "member_account_id" SET NOT NULL;

-- Give the unified asset child columns the names used by access references.
ALTER TABLE "assets"
  RENAME COLUMN "child_account_id" TO "asset_account_id";
ALTER TABLE "assets"
  RENAME COLUMN "child_application_id" TO "asset_application_id";
ALTER TABLE "assets"
  RENAME COLUMN "child_connection_id" TO "asset_connection_id";

ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_child_account_id_fkey" TO "assets_asset_account_id_fkey";
ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_child_application_id_fkey" TO "assets_asset_application_id_fkey";
ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_child_connection_id_fkey" TO "assets_asset_connection_id_fkey";

ALTER INDEX "assets_child_account_id_idx" RENAME TO "assets_asset_account_id_idx";
ALTER INDEX "assets_child_application_id_idx" RENAME TO "assets_asset_application_id_idx";
ALTER INDEX "assets_child_connection_id_idx" RENAME TO "assets_asset_connection_id_idx";

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_id_id_asset_account_id_key" UNIQUE ("parent_id", "id", "asset_account_id"),
  ADD CONSTRAINT "assets_parent_id_id_asset_application_id_key" UNIQUE ("parent_id", "id", "asset_application_id"),
  ADD CONSTRAINT "assets_parent_id_id_asset_connection_id_key" UNIQUE ("parent_id", "id", "asset_connection_id");

ALTER TABLE "access"
  ADD CONSTRAINT "access_member_id_fkey"
    FOREIGN KEY ("member_id") REFERENCES "members" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_member_id_fkey"
    FOREIGN KEY ("parent_id", "member_id") REFERENCES "members" ("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_member_account_id_fkey"
    FOREIGN KEY ("member_account_id") REFERENCES "accounts" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_member_account_id_fkey"
    FOREIGN KEY ("parent_id", "member_account_id") REFERENCES "members" ("parent_id", "account_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_application_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_application_id") REFERENCES "assets" ("parent_id", "id", "asset_application_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_account_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_account_id") REFERENCES "assets" ("parent_id", "id", "asset_account_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_connection_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_connection_id") REFERENCES "assets" ("parent_id", "id", "asset_connection_id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX "access_member_id_idx";
CREATE INDEX "access_member_id_idx" ON "access" ("member_id");
CREATE INDEX "access_member_account_id_idx" ON "access" ("member_account_id");

-- Preserve the existing check constraint after renaming its referenced asset columns.
ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_parent_child_check" TO "assets_parent_asset_check";
