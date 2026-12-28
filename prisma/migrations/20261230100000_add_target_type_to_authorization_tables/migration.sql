CREATE TYPE "target_type" AS ENUM ('account', 'application');

ALTER TABLE "permissions"
ADD COLUMN "target_type" "target_type" NOT NULL DEFAULT 'application';

ALTER TABLE "roles"
ADD COLUMN "target_type" "target_type" NOT NULL DEFAULT 'application';

ALTER TABLE "role_permissions"
ADD COLUMN "target_type" "target_type" NOT NULL DEFAULT 'application';
