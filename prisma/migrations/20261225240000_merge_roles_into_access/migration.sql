ALTER TABLE "access"
  ADD COLUMN "role_member_id" TEXT,
  ADD COLUMN "role_account_id" TEXT,
  ADD COLUMN "role_connection_id" TEXT,
  ADD COLUMN "role_asset_id" TEXT,
  ADD COLUMN "role_asset_type" TEXT,
  ADD COLUMN "role_asset_id_denorm" TEXT,
  ADD COLUMN "role_name" TEXT,
  ADD COLUMN "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN "details" JSONB;

ALTER TABLE "access" DROP CONSTRAINT "access_role_id_fkey";

UPDATE "access" AS access_row
SET
  "role_member_id" = assignment."member_id",
  "role_account_id" = assignment."account_id",
  "role_connection_id" = assignment."connection_id",
  "role_asset_id" = assignment."asset_id",
  "role_asset_type" = assignment."asset_type",
  "role_asset_id_denorm" = assignment."asset_id_denorm",
  "role_name" = assignment."role_name",
  "permissions" = COALESCE(assignment."permissions", '[]'::jsonb),
  "status" = assignment."status",
  "details" = assignment."details",
  "role_id" = assignment."role_id"
FROM "role" AS assignment
WHERE assignment."id" = access_row."role_id";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "access" AS access_row
    LEFT JOIN "role" AS assignment ON assignment."id" = access_row."role_id"
    WHERE assignment."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot merge roles into access: an access row has no matching role assignment';
  END IF;
END $$;

CREATE UNIQUE INDEX "authz_role_name_app_id_key"
  ON "authz_role"("name", "app_id");

ALTER TABLE "authz_role" RENAME TO "roles";
ALTER INDEX "authz_role_name_app_id_key" RENAME TO "roles_name_app_id_key";

UPDATE "roles" SET "permissions" = '[]'::jsonb WHERE "permissions" IS NULL;
ALTER TABLE "roles"
  ALTER COLUMN "permissions" SET DEFAULT '[]'::jsonb,
  ALTER COLUMN "permissions" SET NOT NULL;

DROP TABLE "role";

ALTER TABLE "access"
  ADD CONSTRAINT "access_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_role_account_id_fkey"
    FOREIGN KEY ("role_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_role_connection_id_fkey"
    FOREIGN KEY ("role_connection_id") REFERENCES "connection"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_role_asset_id_fkey"
    FOREIGN KEY ("role_asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_role_member_id_idx" ON "access"("role_member_id");
CREATE INDEX "access_role_account_id_idx" ON "access"("role_account_id");
CREATE INDEX "access_role_connection_id_idx" ON "access"("role_connection_id");
CREATE INDEX "access_role_asset_id_idx" ON "access"("role_asset_id");
CREATE INDEX "access_role_asset_type_idx" ON "access"("role_asset_type");
CREATE INDEX "access_role_asset_id_denorm_idx" ON "access"("role_asset_id_denorm");
