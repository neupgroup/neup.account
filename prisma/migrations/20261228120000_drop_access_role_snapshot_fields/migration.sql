ALTER TABLE "access"
  DROP CONSTRAINT IF EXISTS "access_role_account_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_role_connection_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_role_asset_id_fkey",
  DROP CONSTRAINT IF EXISTS "access_parent_portfolio_id_fkey";

DROP INDEX IF EXISTS "access_role_member_id_idx";
DROP INDEX IF EXISTS "access_role_account_id_idx";
DROP INDEX IF EXISTS "access_role_connection_id_idx";
DROP INDEX IF EXISTS "access_role_asset_id_idx";
DROP INDEX IF EXISTS "access_role_asset_type_idx";
DROP INDEX IF EXISTS "access_role_asset_id_denorm_idx";
DROP INDEX IF EXISTS "access_parent_portfolio_id_idx";

ALTER TABLE "access"
  DROP COLUMN IF EXISTS "role_member_id",
  DROP COLUMN IF EXISTS "role_account_id",
  DROP COLUMN IF EXISTS "role_connection_id",
  DROP COLUMN IF EXISTS "role_asset_id",
  DROP COLUMN IF EXISTS "role_asset_type",
  DROP COLUMN IF EXISTS "role_asset_id_denorm",
  DROP COLUMN IF EXISTS "role_name",
  DROP COLUMN IF EXISTS "permissions",
  DROP COLUMN IF EXISTS "details",
  DROP COLUMN IF EXISTS "parent_portfolio_id";

DROP TABLE IF EXISTS "access_legacy";
