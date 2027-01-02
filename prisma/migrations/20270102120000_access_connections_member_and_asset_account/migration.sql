ALTER TABLE "access_connections"
  ADD COLUMN "parent_id" UUID,
  ADD COLUMN "asset_account_id" TEXT;

UPDATE "access_connections" AS access_connection
SET
  "parent_id" = asset."parent_id",
  "member_id" = member."id",
  "asset_account_id" = COALESCE(asset."asset_account_id", asset_connection."account_id")
FROM "assets" AS asset
JOIN "members" AS member
  ON member."parent_id" = asset."parent_id"
JOIN "connections" AS asset_connection
  ON asset_connection."id" = asset."asset_connection_id"
WHERE asset."id" = access_connection."asset_id"
  AND member."account_id" = access_connection."member_id";

-- Account assets have no asset connection; resolve those rows separately.
UPDATE "access_connections" AS access_connection
SET
  "parent_id" = asset."parent_id",
  "member_id" = member."id",
  "asset_account_id" = asset."asset_account_id"
FROM "assets" AS asset
JOIN "members" AS member
  ON member."parent_id" = asset."parent_id"
WHERE asset."id" = access_connection."asset_id"
  AND asset."asset_account_id" IS NOT NULL
  AND member."account_id" = access_connection."member_id";

ALTER TABLE "access_connections"
  ALTER COLUMN "parent_id" SET NOT NULL,
  ALTER COLUMN "asset_account_id" SET NOT NULL,
  DROP CONSTRAINT "access_connections_member_id_fkey",
  ADD CONSTRAINT "access_connections_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "groups"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_connections_parent_id_member_id_fkey"
    FOREIGN KEY ("parent_id", "member_id")
    REFERENCES "members"("parent_id", "id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_connections_parent_id_asset_id_fkey"
    FOREIGN KEY ("parent_id", "asset_id")
    REFERENCES "assets"("parent_id", "id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_connections_asset_account_id_fkey"
    FOREIGN KEY ("asset_account_id") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_connections_parent_id_idx"
  ON "access_connections"("parent_id");
CREATE INDEX "access_connections_asset_account_id_idx"
  ON "access_connections"("asset_account_id");
