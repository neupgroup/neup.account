ALTER TABLE "role"
  DROP CONSTRAINT IF EXISTS "role_member_id_fkey";

DROP TABLE IF EXISTS "member";
