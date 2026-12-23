ALTER TABLE "connection" DROP CONSTRAINT IF EXISTS "connection_role_id_fkey";
DROP INDEX IF EXISTS "connection_role_id_idx";
ALTER TABLE "connection" DROP COLUMN IF EXISTS "role_id";
