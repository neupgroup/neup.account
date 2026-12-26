-- Verify existing account-scoped rows before tightening their relationships.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "members"
    GROUP BY "parent_id", "child_account_id"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add members(parent_id, account_id) uniqueness: duplicate account memberships exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "access" AS access_row
    LEFT JOIN "members" AS member_row ON member_row."id" = access_row."member_id"
    LEFT JOIN "assets" AS asset_row ON asset_row."id" = access_row."asset_id"
    WHERE access_row."parent_id" IS NULL
       OR member_row."id" IS NULL
       OR asset_row."id" IS NULL
       OR access_row."parent_id" <> member_row."parent_id"
       OR access_row."parent_id" <> asset_row."parent_id"
       OR access_row."member_account_id" <> member_row."child_account_id"
  ) THEN
    RAISE EXCEPTION 'Cannot add account-scoped access foreign keys: an access row has a mismatched parent, member, or asset';
  END IF;
END $$;

ALTER TABLE "members"
  RENAME COLUMN "child_account_id" TO "account_id";

ALTER TABLE "members"
  RENAME CONSTRAINT "members_child_account_id_fkey" TO "members_account_id_fkey";

DROP INDEX "members_child_account_id_idx";
DROP INDEX "members_parent_id_idx";
CREATE INDEX "members_account_id_idx" ON "members" ("account_id");

ALTER TABLE "access"
  DROP CONSTRAINT "access_member_id_fkey",
  DROP CONSTRAINT "access_member_account_id_fkey",
  DROP CONSTRAINT "access_asset_id_fkey",
  ALTER COLUMN "parent_id" SET NOT NULL;

DROP INDEX "access_member_id_idx";
DROP INDEX "access_member_account_id_idx";
DROP INDEX "access_parent_id_idx";
DROP INDEX "assets_parent_id_idx";

ALTER TABLE "access"
  RENAME COLUMN "member_id" TO "account_id";

ALTER TABLE "access"
  RENAME COLUMN "member_account_id" TO "member_id";

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_id_id_key" UNIQUE ("parent_id", "id");

ALTER TABLE "members"
  ADD CONSTRAINT "members_parent_id_id_key" UNIQUE ("parent_id", "id"),
  ADD CONSTRAINT "members_parent_id_account_id_key" UNIQUE ("parent_id", "account_id");

ALTER TABLE "access"
  ADD CONSTRAINT "access_member_id_fkey"
    FOREIGN KEY ("member_id") REFERENCES "accounts" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_account_id_fkey"
    FOREIGN KEY ("parent_id", "account_id") REFERENCES "members" ("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_member_id_fkey"
    FOREIGN KEY ("parent_id", "member_id") REFERENCES "members" ("parent_id", "account_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_id_asset_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id") REFERENCES "assets" ("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_account_id_idx" ON "access" ("account_id");
CREATE INDEX "access_member_id_idx" ON "access" ("member_id");
CREATE INDEX "access_parent_id_idx" ON "access" ("parent_id");
