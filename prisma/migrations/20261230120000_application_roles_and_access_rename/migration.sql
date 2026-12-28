CREATE TABLE "application_roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "description" TEXT,
  "permissions" JSONB NOT NULL,
  "assignable_by" JSONB NOT NULL,
  CONSTRAINT "application_roles_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "access_applications" RENAME TO "application_access";

ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_pkey" TO "application_access_pkey";
ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_application_id_fkey" TO "application_access_application_id_fkey";
ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_parent_id_member_id_fkey" TO "application_access_parent_id_member_id_fkey";
ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_parent_id_fkey" TO "application_access_parent_id_fkey";
ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_role_id_fkey" TO "application_access_role_id_fkey";
ALTER TABLE "application_access" RENAME CONSTRAINT "access_applications_application_member_parent_role_key" TO "application_access_application_member_parent_role_key";

ALTER INDEX "access_applications_application_id_idx" RENAME TO "application_access_application_id_idx";
ALTER INDEX "access_applications_member_id_idx" RENAME TO "application_access_member_id_idx";
ALTER INDEX "access_applications_parent_id_idx" RENAME TO "application_access_parent_id_idx";
ALTER INDEX "access_applications_role_id_idx" RENAME TO "application_access_role_id_idx";
