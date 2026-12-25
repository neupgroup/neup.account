ALTER TABLE "members"
  RENAME COLUMN "portfolio_id" TO "parent_portfolio_id";

ALTER TABLE "members"
  RENAME COLUMN "account_id" TO "child_account_id";

ALTER TABLE "members"
  ALTER COLUMN "parent_portfolio_id" DROP NOT NULL;

ALTER TABLE "members"
  ADD COLUMN "parent_account_id" TEXT;

ALTER TABLE "members"
  RENAME CONSTRAINT "members_portfolio_id_fkey" TO "members_parent_portfolio_id_fkey";

ALTER TABLE "members"
  RENAME CONSTRAINT "members_account_id_fkey" TO "members_child_account_id_fkey";

ALTER TABLE "members"
  ADD CONSTRAINT "members_parent_account_id_fkey"
    FOREIGN KEY ("parent_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "members"
  ADD CONSTRAINT "members_parent_check" CHECK (
    ("parent_account_id" IS NOT NULL) <> ("parent_portfolio_id" IS NOT NULL)
  );

ALTER TYPE "portfolio_member_role" RENAME TO "portfolio_member_role_old";
CREATE TYPE "portfolio_member_role" AS ENUM ('owner', 'manager', 'member');

ALTER TABLE "members"
  ALTER COLUMN "role" TYPE "portfolio_member_role"
  USING "role"::text::"portfolio_member_role";

DROP TYPE "portfolio_member_role_old";

CREATE INDEX "members_parent_portfolio_id_idx"
  ON "members"("parent_portfolio_id")
  WHERE "parent_portfolio_id" IS NOT NULL;

CREATE INDEX "members_parent_account_id_idx"
  ON "members"("parent_account_id")
  WHERE "parent_account_id" IS NOT NULL;

CREATE INDEX "members_child_account_id_idx"
  ON "members"("child_account_id");
