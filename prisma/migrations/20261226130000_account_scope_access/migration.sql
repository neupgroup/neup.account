-- Portfolio-scoped access grants are intentionally discarded as the access
-- table moves to account-only scope.
DELETE FROM "access"
WHERE "parent_portfolio_id" IS NOT NULL
   OR EXISTS (
     SELECT 1
     FROM "members" AS member_row
     WHERE member_row."id" = "access"."member_id"
       AND member_row."parent_portfolio_id" IS NOT NULL
   )
   OR EXISTS (
     SELECT 1
     FROM "assets" AS asset_row
     WHERE asset_row."id" = "access"."asset_id"
       AND asset_row."parent_portfolio_id" IS NOT NULL
   );

ALTER TABLE "access"
  DROP CONSTRAINT "access_parent_portfolio_id_fkey";

DROP INDEX "access_parent_portfolio_id_idx";

ALTER TABLE "access"
  RENAME COLUMN "parent_account_id" TO "parent_id";

ALTER TABLE "access"
  RENAME CONSTRAINT "access_parent_account_id_fkey" TO "access_parent_id_fkey";

ALTER INDEX "access_parent_account_id_idx"
  RENAME TO "access_parent_id_idx";
