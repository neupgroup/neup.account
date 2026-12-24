ALTER TABLE "role"
  DROP CONSTRAINT IF EXISTS "role_member_id_fkey";

ALTER TABLE IF EXISTS "access_legacy"
  DROP CONSTRAINT IF EXISTS "access_member_id_fkey";

DROP TABLE IF EXISTS "member";
