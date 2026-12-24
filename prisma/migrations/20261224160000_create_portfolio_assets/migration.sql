CREATE TYPE "portfolio_asset_type" AS ENUM ('account', 'application', 'connection');

CREATE TABLE "portfolio_assets" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "portfolio_id" TEXT NOT NULL,
    "type" "portfolio_asset_type" NOT NULL,
    "child_account_id" TEXT,
    "child_application_id" TEXT,
    "child_connection_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "added_on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "portfolio_assets_unified_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "portfolio_assets_child_matches_type_check" CHECK (
      ("type" = 'account' AND "child_account_id" IS NOT NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NULL)
      OR ("type" = 'application' AND "child_account_id" IS NULL AND "child_application_id" IS NOT NULL AND "child_connection_id" IS NULL)
      OR ("type" = 'connection' AND "child_account_id" IS NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NOT NULL)
    )
);

CREATE INDEX "portfolio_assets_portfolio_id_idx" ON "portfolio_assets"("portfolio_id");
CREATE INDEX "portfolio_assets_child_account_id_idx" ON "portfolio_assets"("child_account_id");
CREATE INDEX "portfolio_assets_child_application_id_idx" ON "portfolio_assets"("child_application_id");
CREATE INDEX "portfolio_assets_child_connection_id_idx" ON "portfolio_assets"("child_connection_id");

ALTER TABLE "portfolio_assets"
ADD CONSTRAINT "portfolio_assets_portfolio_id_fkey"
  FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "portfolio_assets_child_account_id_fkey"
  FOREIGN KEY ("child_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "portfolio_assets_child_application_id_fkey"
  FOREIGN KEY ("child_application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "portfolio_assets_child_connection_id_fkey"
  FOREIGN KEY ("child_connection_id") REFERENCES "connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
