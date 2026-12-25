ALTER TABLE "linked_accounts" RENAME TO "integrations";

ALTER TABLE "integrations"
  RENAME CONSTRAINT "linked_accounts_pkey" TO "integrations_pkey";

ALTER TABLE "integrations"
  RENAME CONSTRAINT "linked_accounts_connected_by_fkey" TO "integrations_connected_by_fkey";

ALTER TABLE "integrations"
  RENAME CONSTRAINT "linked_accounts_owner_id_fkey" TO "integrations_owner_id_fkey";

ALTER INDEX "linked_accounts_platform_idx" RENAME TO "integrations_platform_idx";
ALTER INDEX "linked_accounts_connected_by_idx" RENAME TO "integrations_connected_by_idx";
ALTER INDEX "linked_accounts_owner_id_idx" RENAME TO "integrations_owner_id_idx";
