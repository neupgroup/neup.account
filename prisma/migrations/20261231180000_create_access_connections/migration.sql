CREATE TABLE "access_connections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "member_id" TEXT NOT NULL,
  "member_account_id" TEXT NOT NULL,
  "member_connection_id" TEXT NOT NULL,
  "application_id" TEXT NOT NULL,
  "asset_id" TEXT NOT NULL,
  "asset_connection_id" TEXT NOT NULL,
  "is_temporary" TIMESTAMP(3),
  "role_id" TEXT NOT NULL,
  "assigned_on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'active',
  CONSTRAINT "access_connections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "access_connections_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_member_account_id_fkey" FOREIGN KEY ("member_account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_member_connection_id_fkey" FOREIGN KEY ("member_connection_id") REFERENCES "connections"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_asset_connection_id_fkey" FOREIGN KEY ("asset_connection_id") REFERENCES "connections"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "access_connections_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "access_connections_member_id_idx" ON "access_connections"("member_id");
CREATE INDEX "access_connections_member_account_id_idx" ON "access_connections"("member_account_id");
CREATE INDEX "access_connections_member_connection_id_idx" ON "access_connections"("member_connection_id");
CREATE INDEX "access_connections_application_id_idx" ON "access_connections"("application_id");
CREATE INDEX "access_connections_asset_id_idx" ON "access_connections"("asset_id");
CREATE INDEX "access_connections_asset_connection_id_idx" ON "access_connections"("asset_connection_id");
CREATE INDEX "access_connections_is_temporary_idx" ON "access_connections"("is_temporary");
CREATE INDEX "access_connections_role_id_idx" ON "access_connections"("role_id");
CREATE INDEX "access_connections_status_idx" ON "access_connections"("status");
