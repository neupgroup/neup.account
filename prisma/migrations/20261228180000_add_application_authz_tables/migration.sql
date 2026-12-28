CREATE TABLE "application_permissions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "app_id" TEXT,
    "scope_for" JSONB DEFAULT '[]',
    "scope_level" JSONB DEFAULT '[]',
    "approval_policy" TEXT DEFAULT 'none',
    "rules" TEXT,
    "status" TEXT,
    "tag" JSONB,
    CONSTRAINT "application_permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "app_id" TEXT,
    "scope_for" JSONB NOT NULL DEFAULT '[]',
    "scope_level" TEXT NOT NULL DEFAULT 'assignable.byTeam',
    "acquisition_type" TEXT NOT NULL DEFAULT 'assignment',
    "approval_policy" TEXT NOT NULL DEFAULT 'none',
    "pushed" BOOLEAN NOT NULL DEFAULT false,
    "applicable_for" JSONB NOT NULL DEFAULT '[]',
    "permissions" JSONB NOT NULL DEFAULT '[]',
    CONSTRAINT "application_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_role_permissions" (
    "id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "scope_for" TEXT NOT NULL,
    "scope_level" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "application_role_permissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "application_role_permissions_role_permission_scope_key"
ON "application_role_permissions"("role_id", "permission_id", "scope_for", "scope_level");
CREATE INDEX "application_role_permissions_role_id_idx" ON "application_role_permissions"("role_id");
CREATE INDEX "application_role_permissions_permission_id_idx" ON "application_role_permissions"("permission_id");

ALTER TABLE "application_permissions" ADD CONSTRAINT "application_permissions_app_id_fkey"
FOREIGN KEY ("app_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_roles" ADD CONSTRAINT "application_roles_app_id_fkey"
FOREIGN KEY ("app_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_role_permissions" ADD CONSTRAINT "application_role_permissions_role_id_fkey"
FOREIGN KEY ("role_id") REFERENCES "application_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_role_permissions" ADD CONSTRAINT "application_role_permissions_permission_id_fkey"
FOREIGN KEY ("permission_id") REFERENCES "application_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
