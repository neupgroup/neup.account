-- Give legacy asset rows a portfolio based on their parent account.
INSERT INTO "portfolios" ("id", "name", "created_on", "account_id")
SELECT
  gen_random_uuid()::text,
  COALESCE(NULLIF(trim(account."displayName"), '') || '''s Portfolio', 'Portfolio'),
  CURRENT_TIMESTAMP,
  account."id"
FROM "account" account
JOIN (
  SELECT DISTINCT "parent_account_id"
  FROM "assets"
  WHERE "parent_account_id" IS NOT NULL
) legacy_owner ON legacy_owner."parent_account_id" = account."id"
WHERE NOT EXISTS (
  SELECT 1 FROM "portfolios" portfolio WHERE portfolio."account_id" = account."id"
)
ON CONFLICT ("account_id") DO NOTHING;

-- Keep old asset IDs when possible and preserve existing equivalent portfolio assets.
CREATE TEMP TABLE "asset_portfolio_asset_migration_map" AS
WITH legacy_targets AS (
  SELECT
    legacy."id" AS old_asset_id,
    portfolio."id" AS portfolio_id,
    CASE legacy."type"
      WHEN 'acc_in_acc' THEN 'account'::"portfolio_asset_type"
      WHEN 'app_in_acc' THEN 'application'::"portfolio_asset_type"
      WHEN 'conn_in_acc' THEN 'connection'::"portfolio_asset_type"
    END AS asset_type,
    CASE WHEN legacy."type" = 'acc_in_acc' THEN legacy."child_account_id" END AS child_account_id,
    CASE WHEN legacy."type" = 'app_in_acc' THEN legacy."child_application_id" END AS child_application_id,
    CASE WHEN legacy."type" = 'conn_in_acc' THEN legacy."child_connection_id" END AS child_connection_id,
    legacy."status"
  FROM "assets" legacy
  JOIN "portfolios" portfolio ON portfolio."account_id" = legacy."parent_account_id"
  WHERE (legacy."type" = 'acc_in_acc' AND legacy."child_account_id" IS NOT NULL)
     OR (legacy."type" = 'app_in_acc' AND legacy."child_application_id" IS NOT NULL)
     OR (legacy."type" = 'conn_in_acc' AND legacy."child_connection_id" IS NOT NULL)
), targets_with_existing AS (
  SELECT
    target.*,
    existing."id" AS matching_asset_id
  FROM legacy_targets target
  LEFT JOIN LATERAL (
    SELECT candidate."id"
    FROM "portfolio_assets" candidate
    WHERE candidate."portfolio_id" = target."portfolio_id"
      AND candidate."type" = target."asset_type"
      AND candidate."child_account_id" IS NOT DISTINCT FROM target."child_account_id"
      AND candidate."child_application_id" IS NOT DISTINCT FROM target."child_application_id"
      AND candidate."child_connection_id" IS NOT DISTINCT FROM target."child_connection_id"
    ORDER BY candidate."id"
    LIMIT 1
  ) existing ON TRUE
)
SELECT
  target."old_asset_id",
  target."portfolio_id",
  target."asset_type",
  target."child_account_id",
  target."child_application_id",
  target."child_connection_id",
  target."status",
  COALESCE(
    target."matching_asset_id",
    CASE
      WHEN NOT EXISTS (SELECT 1 FROM "portfolio_assets" current_asset WHERE current_asset."id" = target."old_asset_id")
        THEN target."old_asset_id"
      ELSE gen_random_uuid()::text
    END
  ) AS new_asset_id
FROM targets_with_existing target;

-- Drop old asset foreign keys before references are rewritten to portfolio asset IDs.
DO $$
DECLARE foreign_key_record RECORD;
BEGIN
  FOR foreign_key_record IN
    SELECT source.relname AS table_name, foreign_key.conname
    FROM pg_constraint foreign_key
    JOIN pg_class source ON source.oid = foreign_key.conrelid
    WHERE foreign_key.contype = 'f'
      AND foreign_key.confrelid = to_regclass('public.assets')
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', foreign_key_record.table_name, foreign_key_record.conname);
  END LOOP;
END $$;

INSERT INTO "portfolio_assets" (
  "id", "portfolio_id", "type", "child_account_id", "child_application_id", "child_connection_id", "status", "added_on"
)
SELECT
  mapping."new_asset_id",
  mapping."portfolio_id",
  mapping."asset_type",
  mapping."child_account_id",
  mapping."child_application_id",
  mapping."child_connection_id",
  COALESCE(mapping."status", 'active'),
  CURRENT_TIMESTAMP
FROM "asset_portfolio_asset_migration_map" mapping
WHERE NOT EXISTS (
  SELECT 1 FROM "portfolio_assets" current_asset WHERE current_asset."id" = mapping."new_asset_id"
);

-- Preserve references in current access and role tables; ignore legacy assets without a parent portfolio.
DELETE FROM "access" current_access
WHERE EXISTS (SELECT 1 FROM "assets" legacy WHERE legacy."id" = current_access."asset_id")
  AND NOT EXISTS (
    SELECT 1 FROM "asset_portfolio_asset_migration_map" mapping WHERE mapping."old_asset_id" = current_access."asset_id"
  );
UPDATE "access" current_access
SET "asset_id" = mapping."new_asset_id"
FROM "asset_portfolio_asset_migration_map" mapping
WHERE current_access."asset_id" = mapping."old_asset_id";

UPDATE "role" role_row
SET "asset_id" = mapping."new_asset_id"
FROM "asset_portfolio_asset_migration_map" mapping
WHERE role_row."asset_id" = mapping."old_asset_id";
UPDATE "role" role_row
SET "asset_id" = NULL
WHERE EXISTS (SELECT 1 FROM "assets" legacy WHERE legacy."id" = role_row."asset_id")
  AND NOT EXISTS (
    SELECT 1 FROM "asset_portfolio_asset_migration_map" mapping WHERE mapping."old_asset_id" = role_row."asset_id"
  );

DO $$
BEGIN
  IF to_regclass('public.authz_assets_access_grant') IS NOT NULL THEN
    DELETE FROM "authz_assets_access_grant" grant_row
    WHERE EXISTS (SELECT 1 FROM "assets" legacy WHERE legacy."id" = grant_row."asset_id")
      AND NOT EXISTS (
        SELECT 1 FROM "asset_portfolio_asset_migration_map" mapping WHERE mapping."old_asset_id" = grant_row."asset_id"
      );
    UPDATE "authz_assets_access_grant" grant_row
    SET "asset_id" = mapping."new_asset_id"
    FROM "asset_portfolio_asset_migration_map" mapping
    WHERE grant_row."asset_id" = mapping."old_asset_id";
  END IF;
END $$;

-- Update the archived access table when it still has an asset_id column.
DO $$
BEGIN
  IF to_regclass('public.access_legacy') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'access_legacy' AND column_name = 'asset_id'
     ) THEN
    EXECUTE 'DELETE FROM "access_legacy" old_access
      WHERE EXISTS (SELECT 1 FROM "assets" legacy WHERE legacy."id" = old_access."asset_id")
        AND NOT EXISTS (SELECT 1 FROM "asset_portfolio_asset_migration_map" mapping WHERE mapping."old_asset_id" = old_access."asset_id")';
    EXECUTE 'UPDATE "access_legacy" old_access
      SET "asset_id" = mapping."new_asset_id"
      FROM "asset_portfolio_asset_migration_map" mapping
      WHERE old_access."asset_id" = mapping."old_asset_id"';
  END IF;
END $$;

DROP TABLE "assets";
DROP TYPE IF EXISTS "asset_type";

ALTER TABLE "access"
  ADD CONSTRAINT "access_asset_id_fkey"
  FOREIGN KEY ("asset_id") REFERENCES "portfolio_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role"
  ADD CONSTRAINT "role_asset_id_fkey"
  FOREIGN KEY ("asset_id") REFERENCES "portfolio_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
DO $$
BEGIN
  IF to_regclass('public.authz_assets_access_grant') IS NOT NULL THEN
    ALTER TABLE "authz_assets_access_grant"
      ADD CONSTRAINT "authz_assets_access_grant_asset_id_fkey"
      FOREIGN KEY ("asset_id") REFERENCES "portfolio_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DROP TABLE "asset_portfolio_asset_migration_map";
