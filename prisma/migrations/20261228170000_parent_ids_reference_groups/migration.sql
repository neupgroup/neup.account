-- Parent scopes now reference groups. Run prisma/scripts/backfill-groups.sql
-- after the groups table migration and before applying this migration.
-- Statements are safe to repeat after Prisma marks a partial attempt rolled back.

ALTER TABLE "access"
  DROP CONSTRAINT IF EXISTS "access_parent_id_member_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_member_account_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_asset_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_asset_id_application_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_asset_id_account_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_asset_id_connection_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_id_fkey";

ALTER TABLE "assets" DROP CONSTRAINT IF EXISTS "assets_parent_id_fkey";
ALTER TABLE "members" DROP CONSTRAINT IF EXISTS "members_parent_id_fkey";

ALTER TABLE "assets" ALTER COLUMN "parent_id" TYPE UUID USING "parent_id"::uuid;
ALTER TABLE "members" ALTER COLUMN "parent_id" TYPE UUID USING "parent_id"::uuid;
ALTER TABLE "access" ALTER COLUMN "parent_id" TYPE UUID USING "parent_id"::uuid;

DROP INDEX IF EXISTS "groups_account_id_idx";
ALTER TABLE "groups" DROP CONSTRAINT IF EXISTS "groups_account_id_key";
ALTER TABLE "groups"
  ADD CONSTRAINT "groups_account_id_key" UNIQUE ("account_id");

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "members"
  ADD CONSTRAINT "members_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "access"
  ADD CONSTRAINT "access_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_member_id_fkey"
    FOREIGN KEY ("parent_id", "member_id") REFERENCES "members"("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_member_account_id_fkey"
    FOREIGN KEY ("parent_id", "member_account_id") REFERENCES "members"("parent_id", "account_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id") REFERENCES "assets"("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_application_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_application_id") REFERENCES "assets"("parent_id", "id", "asset_application_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_account_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_account_id") REFERENCES "assets"("parent_id", "id", "asset_account_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_connection_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id", "asset_connection_id") REFERENCES "assets"("parent_id", "id", "asset_connection_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION ensure_account_group()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."accountType" IN ('individual', 'brand', 'subbrand', 'dependent') THEN
    INSERT INTO "groups" ("id", "type", "account_id")
    VALUES (NEW."id"::uuid,
            CASE WHEN NEW."accountType" IN ('brand', 'subbrand') THEN 'brand'::"group_type"
                 ELSE NEW."accountType"::"group_type"
            END,
            NEW."id")
    ON CONFLICT ("account_id") DO UPDATE
      SET "id" = EXCLUDED."id", "type" = EXCLUDED."type";
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "accounts_ensure_group_trigger" ON "accounts";
CREATE TRIGGER "accounts_ensure_group_trigger"
AFTER INSERT OR UPDATE OF "accountType" ON "accounts"
FOR EACH ROW
EXECUTE FUNCTION ensure_account_group();
