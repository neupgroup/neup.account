-- Existing rows stored the account ID in portfolio_id. Convert those rows
-- to the portfolio primary key before changing the foreign key target.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "portfolio_members" member
    LEFT JOIN "portfolios" portfolio ON portfolio."account_id" = member."portfolio_id"
    WHERE portfolio."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot migrate portfolio_members: one or more portfolio_id values have no matching portfolio.account_id';
  END IF;
END $$;

UPDATE "portfolio_members" member
SET "portfolio_id" = portfolio."id"
FROM "portfolios" portfolio
WHERE member."portfolio_id" = portfolio."account_id";

ALTER TABLE "portfolio_members"
DROP CONSTRAINT IF EXISTS "portfolio_members_portfolio_id_fkey";

ALTER TABLE "portfolio_members"
ADD CONSTRAINT "portfolio_members_portfolio_id_fkey"
FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
