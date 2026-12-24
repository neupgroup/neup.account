ALTER TABLE "portfolio_members" RENAME TO "members";

ALTER TABLE "members"
  RENAME CONSTRAINT "portfolio_members_pkey" TO "members_pkey";

ALTER TABLE "members"
  RENAME CONSTRAINT "portfolio_members_portfolio_id_fkey" TO "members_portfolio_id_fkey";

ALTER TABLE "members"
  RENAME CONSTRAINT "portfolio_members_account_id_fkey" TO "members_account_id_fkey";
