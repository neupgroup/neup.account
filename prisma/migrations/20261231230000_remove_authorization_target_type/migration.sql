ALTER TABLE "permissions" DROP COLUMN IF EXISTS "target_type";
ALTER TABLE "roles" DROP COLUMN IF EXISTS "target_type";
ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "target_type";

DROP TYPE IF EXISTS "target_type";
