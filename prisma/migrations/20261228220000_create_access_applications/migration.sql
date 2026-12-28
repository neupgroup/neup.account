CREATE TABLE IF NOT EXISTS "access_applications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "application_id" TEXT NOT NULL,
  "member_id" TEXT NOT NULL,
  "parent_id" UUID NOT NULL,
  "role_id" TEXT NOT NULL,

  CONSTRAINT "access_applications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "access_applications_application_id_fkey"
    FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_applications_parent_id_member_id_fkey"
    FOREIGN KEY ("parent_id", "member_id") REFERENCES "members"("parent_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_applications_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_applications_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_applications_application_member_parent_role_key"
    UNIQUE ("application_id", "member_id", "parent_id", "role_id")
);

CREATE INDEX IF NOT EXISTS "access_applications_application_id_idx" ON "access_applications"("application_id");
CREATE INDEX IF NOT EXISTS "access_applications_member_id_idx" ON "access_applications"("member_id");
CREATE INDEX IF NOT EXISTS "access_applications_parent_id_idx" ON "access_applications"("parent_id");
CREATE INDEX IF NOT EXISTS "access_applications_role_id_idx" ON "access_applications"("role_id");
