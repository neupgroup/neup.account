CREATE TYPE "account_access_role" AS ENUM ('viewer', 'manager', 'administrator');

CREATE TABLE "account_access" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "asset_id" TEXT NOT NULL,
  "asset_account_id" TEXT NOT NULL,
  "member_id" TEXT NOT NULL,
  "member_account_id" TEXT NOT NULL,
  "role" "account_access_role" NOT NULL,
  "is_temporary" TIMESTAMP(3),
  "parent_id" UUID NOT NULL,
  "assigned_on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_access_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_access_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "account_access_asset_account_id_fkey" FOREIGN KEY ("asset_account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "account_access_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "account_access_member_account_id_fkey" FOREIGN KEY ("member_account_id") REFERENCES "account_individual"("accountId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "account_access_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "account_access_asset_id_idx" ON "account_access"("asset_id");
CREATE INDEX "account_access_asset_account_id_idx" ON "account_access"("asset_account_id");
CREATE INDEX "account_access_member_id_idx" ON "account_access"("member_id");
CREATE INDEX "account_access_member_account_id_idx" ON "account_access"("member_account_id");
CREATE INDEX "account_access_parent_id_idx" ON "account_access"("parent_id");
