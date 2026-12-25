ALTER TABLE "assets"
  ALTER COLUMN "parent_portfolio_id" DROP NOT NULL;

UPDATE "assets"
SET "parent_account_id" = NULL
WHERE "parent_portfolio_id" IS NOT NULL
  AND "parent_account_id" IS NOT NULL;

ALTER TABLE "assets"
  ADD CONSTRAINT "assets_parent_child_check" CHECK (
    (("parent_account_id" IS NOT NULL) <> ("parent_portfolio_id" IS NOT NULL))
    AND (
      ("child_account_id" IS NOT NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NULL)
      OR ("child_account_id" IS NULL AND "child_application_id" IS NOT NULL AND "child_connection_id" IS NULL)
      OR ("child_account_id" IS NULL AND "child_application_id" IS NULL AND "child_connection_id" IS NOT NULL)
    )
  );
