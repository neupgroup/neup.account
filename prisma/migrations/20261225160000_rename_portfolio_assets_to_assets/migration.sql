ALTER TABLE "portfolio_assets" RENAME TO "assets";

ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_unified_pkey" TO "assets_unified_pkey";
ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_portfolio_id_fkey" TO "assets_portfolio_id_fkey";
ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_child_account_id_fkey" TO "assets_child_account_id_fkey";
ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_child_application_id_fkey" TO "assets_child_application_id_fkey";
ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_child_connection_id_fkey" TO "assets_child_connection_id_fkey";
ALTER TABLE "assets" RENAME CONSTRAINT "portfolio_assets_child_matches_type_check" TO "assets_child_matches_type_check";

ALTER INDEX "portfolio_assets_portfolio_id_idx" RENAME TO "assets_portfolio_id_idx";
ALTER INDEX "portfolio_assets_child_account_id_idx" RENAME TO "assets_child_account_id_idx";
ALTER INDEX "portfolio_assets_child_application_id_idx" RENAME TO "assets_child_application_id_idx";
ALTER INDEX "portfolio_assets_child_connection_id_idx" RENAME TO "assets_child_connection_id_idx";
