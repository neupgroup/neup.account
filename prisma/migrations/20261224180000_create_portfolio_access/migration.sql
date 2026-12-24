CREATE TYPE "access_status" AS ENUM ('active', 'hold');

CREATE TABLE "portfolio_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "asset_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "portfolio_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "status" "access_status" NOT NULL DEFAULT 'active',
    "assigned_on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "portfolio_access_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "portfolio_access" RENAME TO "access";
ALTER TABLE "access" RENAME CONSTRAINT "portfolio_access_pkey" TO "access_pkey";

ALTER TABLE "access"
    ADD CONSTRAINT "access_asset_id_fkey"
        FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "access_member_id_fkey"
        FOREIGN KEY ("member_id") REFERENCES "portfolio_members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "access_portfolio_id_fkey"
        FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "access_role_id_fkey"
        FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_asset_id_idx" ON "access"("asset_id");
CREATE INDEX "access_member_id_idx" ON "access"("member_id");
CREATE INDEX "access_portfolio_id_idx" ON "access"("portfolio_id");
CREATE INDEX "access_role_id_idx" ON "access"("role_id");
CREATE INDEX "access_status_idx" ON "access"("status");
