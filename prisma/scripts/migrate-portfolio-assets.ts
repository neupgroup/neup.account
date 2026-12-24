import 'dotenv/config';
import prisma, { Prisma } from '@neup/core/database/prisma';

type LegacyAccountAsset = { id: string; account_id: string };
type LegacyApplicationAsset = { id: string; application_id: string };
type LegacyTempAsset = {
  id: string;
  asset_type: 'account' | 'application';
  account_id: string | null;
  application_id: string | null;
};

const sourceTables = [
  'portfolio_assets_accounts',
  'portfolio_assets_applications',
  'portfolio_assets_tempassets',
] as const;

/** Moves legacy portfolio asset rows into the unified portfolio_assets table and drops the source tables atomically. */
async function migratePortfolioAssets() {
  await prisma.$transaction(async (transaction) => {
    const existingTables = await transaction.$queryRaw<Array<{ table_name: string | null }>>(Prisma.sql`
      SELECT unnest(ARRAY[
        to_regclass('public.portfolio_assets_accounts')::text,
        to_regclass('public.portfolio_assets_applications')::text,
        to_regclass('public.portfolio_assets_tempassets')::text
      ]) AS table_name
    `);
    if (existingTables.some((table) => table.table_name === null)) {
      throw new Error('One or more legacy portfolio asset tables are missing; no data was changed.');
    }

    const accountAssets = await transaction.$queryRaw<LegacyAccountAsset[]>(Prisma.sql`
      SELECT id, account_id FROM "portfolio_assets_accounts" ORDER BY id
    `);
    const applicationAssets = await transaction.$queryRaw<LegacyApplicationAsset[]>(Prisma.sql`
      SELECT id, application_id FROM "portfolio_assets_applications" ORDER BY id
    `);
    const tempAssets = await transaction.$queryRaw<LegacyTempAsset[]>(Prisma.sql`
      SELECT id, asset_type, account_id, application_id
      FROM "portfolio_assets_tempassets"
      ORDER BY id
    `);

    const missingAccountPortfolios = await transaction.$queryRaw<Array<{ account_id: string }>>(Prisma.sql`
      SELECT source.account_id
      FROM "portfolio_assets_accounts" source
      LEFT JOIN "portfolios" portfolio ON portfolio.account_id = source.account_id
      WHERE portfolio.id IS NULL
      LIMIT 20
    `);
    const missingApplicationPortfolios = await transaction.$queryRaw<Array<{ application_id: string }>>(Prisma.sql`
      SELECT source.application_id
      FROM "portfolio_assets_applications" source
      JOIN "application" application ON application.id = source.application_id
      LEFT JOIN "portfolios" portfolio ON portfolio.account_id = application.developer
      WHERE application.developer IS NULL OR portfolio.id IS NULL
      LIMIT 20
    `);
    const missingTempAccountPortfolios = await transaction.$queryRaw<Array<{ tempasset_id: string }>>(Prisma.sql`
      SELECT source.id AS tempasset_id
      FROM "portfolio_assets_tempassets" source
      LEFT JOIN "portfolios" portfolio ON portfolio.account_id = source.account_id
      WHERE source.account_id IS NOT NULL AND portfolio.id IS NULL
      LIMIT 20
    `);
    const missingTempApplicationPortfolios = await transaction.$queryRaw<Array<{ tempasset_id: string }>>(Prisma.sql`
      SELECT source.id AS tempasset_id
      FROM "portfolio_assets_tempassets" source
      JOIN "application" application ON application.id = source.application_id
      LEFT JOIN "portfolios" portfolio ON portfolio.account_id = application.developer
      WHERE source.application_id IS NOT NULL AND (application.developer IS NULL OR portfolio.id IS NULL)
      LIMIT 20
    `);

    if (
      missingAccountPortfolios.length ||
      missingApplicationPortfolios.length ||
      missingTempAccountPortfolios.length ||
      missingTempApplicationPortfolios.length
    ) {
      throw new Error(JSON.stringify({
        message: 'Some legacy assets have no matching portfolio. No data was changed; create or associate the missing portfolios, then rerun.',
        accountAssetsWithoutPortfolio: missingAccountPortfolios.map((row) => row.account_id),
        applicationAssetsWithoutPortfolio: missingApplicationPortfolios.map((row) => row.application_id),
        tempAccountAssetsWithoutPortfolio: missingTempAccountPortfolios.map((row) => row.tempasset_id),
        tempApplicationAssetsWithoutPortfolio: missingTempApplicationPortfolios.map((row) => row.tempasset_id),
      }));
    }

    await transaction.$executeRaw(Prisma.sql`
      INSERT INTO "portfolio_assets" ("id", "portfolio_id", "type", "child_account_id", "status", "added_on")
      SELECT gen_random_uuid()::text, portfolio.id, 'account'::"portfolio_asset_type", source.account_id, 'active', CURRENT_TIMESTAMP
      FROM "portfolio_assets_accounts" source
      JOIN "portfolios" portfolio ON portfolio.account_id = source.account_id
    `);
    await transaction.$executeRaw(Prisma.sql`
      INSERT INTO "portfolio_assets" ("id", "portfolio_id", "type", "child_application_id", "status", "added_on")
      SELECT gen_random_uuid()::text, portfolio.id, 'application'::"portfolio_asset_type", source.application_id, 'active', CURRENT_TIMESTAMP
      FROM "portfolio_assets_applications" source
      JOIN "application" application ON application.id = source.application_id
      JOIN "portfolios" portfolio ON portfolio.account_id = application.developer
    `);

    for (const asset of tempAssets) {
      if (asset.account_id) {
        await transaction.$executeRaw(Prisma.sql`
          INSERT INTO "portfolio_assets" ("id", "portfolio_id", "type", "child_account_id", "status", "added_on")
          SELECT gen_random_uuid()::text, portfolio.id, 'account'::"portfolio_asset_type", ${asset.account_id}, 'active', CURRENT_TIMESTAMP
          FROM "portfolios" portfolio
          WHERE portfolio.account_id = ${asset.account_id}
        `);
      }
      if (asset.application_id) {
        await transaction.$executeRaw(Prisma.sql`
          INSERT INTO "portfolio_assets" ("id", "portfolio_id", "type", "child_application_id", "status", "added_on")
          SELECT gen_random_uuid()::text, portfolio.id, 'application'::"portfolio_asset_type", ${asset.application_id}, 'active', CURRENT_TIMESTAMP
          FROM "application" application
          JOIN "portfolios" portfolio ON portfolio.account_id = application.developer
          WHERE application.id = ${asset.application_id}
        `);
      }
    }

    for (const tableName of sourceTables) {
      await transaction.$executeRaw(Prisma.sql`DROP TABLE ${Prisma.raw(`"${tableName}"`)}`);
    }

    console.info(`Moved ${accountAssets.length} account, ${applicationAssets.length} application, and ${tempAssets.length} temporary asset rows; dropped legacy tables.`);
  });
}

/** Runs the migration and closes the Prisma connection. */
async function main() {
  try {
    await migratePortfolioAssets();
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Portfolio asset data migration failed.', error);
  process.exitCode = 1;
});
