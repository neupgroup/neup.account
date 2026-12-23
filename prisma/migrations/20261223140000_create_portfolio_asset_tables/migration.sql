CREATE TYPE "portfolio_temp_asset_type" AS ENUM ('application', 'account');

CREATE TABLE "portfolio_assets_accounts" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "account_id" TEXT NOT NULL,
    CONSTRAINT "portfolio_assets_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "portfolio_assets_accounts_account_id_key" ON "portfolio_assets_accounts"("account_id");
ALTER TABLE "portfolio_assets_accounts"
ADD CONSTRAINT "portfolio_assets_accounts_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "portfolio_assets_applications" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "application_id" TEXT NOT NULL,
    CONSTRAINT "portfolio_assets_applications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "portfolio_assets_applications_application_id_key" ON "portfolio_assets_applications"("application_id");
ALTER TABLE "portfolio_assets_applications"
ADD CONSTRAINT "portfolio_assets_applications_application_id_fkey"
FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "portfolio_assets_tempassets" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "asset_type" "portfolio_temp_asset_type" NOT NULL,
    "application_id" TEXT,
    "account_id" TEXT,
    CONSTRAINT "portfolio_assets_tempassets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "portfolio_assets_tempassets_has_asset_check" CHECK ("application_id" IS NOT NULL OR "account_id" IS NOT NULL)
);
ALTER TABLE "portfolio_assets_tempassets"
ADD CONSTRAINT "portfolio_assets_tempassets_application_id_fkey"
FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "portfolio_assets_tempassets_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
