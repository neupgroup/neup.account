ALTER TABLE "permissions"
ALTER COLUMN "target_type" DROP DEFAULT;

ALTER TABLE "roles"
ALTER COLUMN "target_type" DROP DEFAULT;

ALTER TABLE "role_permissions"
ALTER COLUMN "target_type" DROP DEFAULT;
