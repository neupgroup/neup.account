CREATE TYPE "portfolio_member_status" AS ENUM ('invited', 'active', 'inactive', 'paused');
CREATE TYPE "portfolio_member_role" AS ENUM ('member', 'owner', 'manager');

CREATE TABLE "portfolio_members" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "portfolio_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "status" "portfolio_member_status" NOT NULL,
    "details" JSONB NOT NULL,
    "role" "portfolio_member_role" NOT NULL,
    "added_on" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "portfolio_members_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "portfolio_members"
ADD CONSTRAINT "portfolio_members_portfolio_id_fkey"
FOREIGN KEY ("portfolio_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "portfolio_members_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
