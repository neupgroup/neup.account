ALTER TABLE "account_access" RENAME TO "access_account";
ALTER TYPE "account_access_role" RENAME TO "access_account_role";

ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_pkey" TO "access_account_pkey";
ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_asset_id_fkey" TO "access_account_asset_id_fkey";
ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_asset_account_id_fkey" TO "access_account_asset_account_id_fkey";
ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_member_id_fkey" TO "access_account_member_id_fkey";
ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_member_account_id_fkey" TO "access_account_member_account_id_fkey";
ALTER TABLE "access_account" RENAME CONSTRAINT "account_access_parent_id_fkey" TO "access_account_parent_id_fkey";

ALTER INDEX "account_access_asset_id_idx" RENAME TO "access_account_asset_id_idx";
ALTER INDEX "account_access_asset_account_id_idx" RENAME TO "access_account_asset_account_id_idx";
ALTER INDEX "account_access_member_id_idx" RENAME TO "access_account_member_id_idx";
ALTER INDEX "account_access_member_account_id_idx" RENAME TO "access_account_member_account_id_idx";
ALTER INDEX "account_access_parent_id_idx" RENAME TO "access_account_parent_id_idx";
