-- Portfolio-scoped assets are discarded as assets move to account-only scope.
DELETE FROM "assets"
WHERE "parent_portfolio_id" IS NOT NULL;

ALTER TABLE "assets"
  DROP CONSTRAINT "assets_parent_child_check",
  DROP CONSTRAINT "assets_parent_portfolio_id_fkey",
  ALTER COLUMN "parent_account_id" SET NOT NULL;

DROP INDEX "assets_parent_portfolio_id_idx";

ALTER TABLE "assets"
  RENAME COLUMN "parent_account_id" TO "parent_id";

ALTER TABLE "assets"
  DROP COLUMN "parent_portfolio_id",
  DROP COLUMN "type";

ALTER TABLE "assets"
  RENAME CONSTRAINT "assets_parent_account_id_fkey" TO "assets_parent_id_fkey";

ALTER INDEX "assets_parent_account_id_idx"
  RENAME TO "assets_parent_id_idx";

DROP TYPE "portfolio_asset_type";

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_child_check" CHECK (
    "parent_id" IS NOT NULL
    AND (
      ("child_account_id" IS NOT NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NULL)
      OR ("child_account_id" IS NULL AND "child_application_id" IS NOT NULL AND "child_connection_id" IS NULL)
      OR ("child_account_id" IS NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NOT NULL)
    )
  );
