ALTER TABLE "assets"
  RENAME COLUMN "portfolio_id" TO "parent_portfolio_id";

ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_portfolio_id_fkey" TO "assets_parent_portfolio_id_fkey";

ALTER INDEX "assets_portfolio_id_idx" RENAME TO "assets_parent_portfolio_id_idx";

ALTER TABLE "assets"
  ADD COLUMN "parent_account_id" TEXT;

UPDATE "assets" AS asset
SET "parent_account_id" = portfolio."account_id"
FROM "portfolios" AS portfolio
WHERE portfolio."id" = asset."parent_portfolio_id";

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_account_id_fkey"
    FOREIGN KEY ("parent_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "assets_parent_account_id_idx" ON "assets"("parent_account_id");
