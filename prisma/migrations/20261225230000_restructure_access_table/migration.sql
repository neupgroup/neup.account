ALTER TABLE "access"
  ADD COLUMN "member_account_id" TEXT,
  ADD COLUMN "asset_application_id" TEXT,
  ADD COLUMN "asset_account_id" TEXT,
  ADD COLUMN "asset_connection_id" TEXT,
  ADD COLUMN "parent_account_id" TEXT;

UPDATE "access" AS access_row
SET
  "member_account_id" = member."child_account_id",
  "asset_application_id" = CASE WHEN asset."type" = 'application' THEN asset."child_application_id" END,
  "asset_account_id" = CASE WHEN asset."type" = 'account' THEN asset."child_account_id" END,
  "asset_connection_id" = CASE WHEN asset."type" = 'connection' THEN (
    SELECT connection."account_id"
    FROM "connection" AS connection
    WHERE connection."id" = asset."child_connection_id"
  ) END,
  "parent_account_id" = portfolio."account_id"
FROM "members" AS member, "assets" AS asset, "portfolios" AS portfolio
WHERE member."id" = access_row."member_id"
  AND asset."id" = access_row."asset_id"
  AND portfolio."id" = access_row."portfolio_id";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "access"
    WHERE "member_account_id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot migrate access rows: member, asset, or portfolio reference is missing';
  END IF;
END $$;

ALTER TABLE "access"
  ALTER COLUMN "member_account_id" SET NOT NULL;

ALTER TABLE "access"
  RENAME COLUMN "portfolio_id" TO "parent_portfolio_id";

ALTER TABLE "access"
  ALTER COLUMN "parent_portfolio_id" DROP NOT NULL;

ALTER TABLE "access"
  DROP CONSTRAINT "access_portfolio_id_fkey",
  DROP COLUMN "status";

DROP INDEX IF EXISTS "access_status_idx";
DROP INDEX IF EXISTS "access_portfolio_id_idx";
DROP TYPE IF EXISTS "access_status";

ALTER TABLE "access"
  ADD CONSTRAINT "access_member_account_id_fkey"
    FOREIGN KEY ("member_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_asset_application_id_fkey"
    FOREIGN KEY ("asset_application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_asset_account_id_fkey"
    FOREIGN KEY ("asset_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_asset_connection_id_fkey"
    FOREIGN KEY ("asset_connection_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_portfolio_id_fkey"
    FOREIGN KEY ("parent_portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "access_parent_account_id_fkey"
    FOREIGN KEY ("parent_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_member_account_id_idx" ON "access"("member_account_id");
CREATE INDEX "access_asset_application_id_idx" ON "access"("asset_application_id") WHERE "asset_application_id" IS NOT NULL;
CREATE INDEX "access_asset_account_id_idx" ON "access"("asset_account_id") WHERE "asset_account_id" IS NOT NULL;
CREATE INDEX "access_asset_connection_id_idx" ON "access"("asset_connection_id") WHERE "asset_connection_id" IS NOT NULL;
CREATE INDEX "access_parent_portfolio_id_idx" ON "access"("parent_portfolio_id") WHERE "parent_portfolio_id" IS NOT NULL;
CREATE INDEX "access_parent_account_id_idx" ON "access"("parent_account_id") WHERE "parent_account_id" IS NOT NULL;
