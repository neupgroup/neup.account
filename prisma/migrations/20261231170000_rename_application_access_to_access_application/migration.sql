ALTER TABLE "application_access" RENAME TO "access_application";

ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_pkey" TO "access_application_pkey";
ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_application_id_fkey" TO "access_application_application_id_fkey";
ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_parent_id_member_id_fkey" TO "access_application_parent_id_member_id_fkey";
ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_parent_id_fkey" TO "access_application_parent_id_fkey";
ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_role_id_fkey" TO "access_application_role_id_fkey";
ALTER TABLE "access_application" RENAME CONSTRAINT "application_access_application_member_parent_role_key" TO "access_application_application_member_parent_role_key";

ALTER INDEX "application_access_application_id_idx" RENAME TO "access_application_application_id_idx";
ALTER INDEX "application_access_member_id_idx" RENAME TO "access_application_member_id_idx";
ALTER INDEX "application_access_parent_id_idx" RENAME TO "access_application_parent_id_idx";
ALTER INDEX "application_access_role_id_idx" RENAME TO "access_application_role_id_idx";
