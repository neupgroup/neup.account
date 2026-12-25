ALTER TABLE "authz_role_permission_map" RENAME TO "role_permissions";

ALTER TABLE "role_permissions"
  RENAME CONSTRAINT "authz_role_permission_map_pkey" TO "role_permissions_pkey";
ALTER TABLE "role_permissions"
  RENAME CONSTRAINT "authz_role_permission_map_role_id_fkey" TO "role_permissions_role_id_fkey";
ALTER TABLE "role_permissions"
  RENAME CONSTRAINT "authz_role_permission_map_permission_id_fkey" TO "role_permissions_permission_id_fkey";

ALTER INDEX "authz_role_permission_map_role_permission_scope_key"
  RENAME TO "role_permissions_role_permission_scope_key";
ALTER INDEX "authz_role_permission_map_role_id_idx"
  RENAME TO "role_permissions_role_id_idx";
ALTER INDEX "authz_role_permission_map_permission_id_idx"
  RENAME TO "role_permissions_permission_id_idx";
