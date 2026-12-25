ALTER TABLE "authz_permission" RENAME TO "permissions";
ALTER INDEX "authz_permission_name_app_id_key" RENAME TO "permissions_name_app_id_key";
