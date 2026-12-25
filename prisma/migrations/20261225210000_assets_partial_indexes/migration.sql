DROP INDEX "assets_parent_portfolio_id_idx";
CREATE INDEX "assets_parent_portfolio_id_idx"
  ON "assets"("parent_portfolio_id")
  WHERE "parent_portfolio_id" IS NOT NULL;

DROP INDEX "assets_parent_account_id_idx";
CREATE INDEX "assets_parent_account_id_idx"
  ON "assets"("parent_account_id")
  WHERE "parent_account_id" IS NOT NULL;

DROP INDEX "assets_child_account_id_idx";
CREATE INDEX "assets_child_account_id_idx"
  ON "assets"("child_account_id")
  WHERE "child_account_id" IS NOT NULL;

DROP INDEX "assets_child_application_id_idx";
CREATE INDEX "assets_child_application_id_idx"
  ON "assets"("child_application_id")
  WHERE "child_application_id" IS NOT NULL;

DROP INDEX "assets_child_connection_id_idx";
CREATE INDEX "assets_child_connection_id_idx"
  ON "assets"("child_connection_id")
  WHERE "child_connection_id" IS NOT NULL;
