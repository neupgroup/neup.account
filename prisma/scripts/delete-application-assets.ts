import 'dotenv/config';
import prisma from '@neup/core/database/prisma';

type ApplicationAssetCleanupCounts = {
  assets: number;
};

/** Counts application-only asset rows that will be deleted. */
async function getApplicationAssetCleanupCounts(): Promise<ApplicationAssetCleanupCounts> {
  const assetRows = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT COUNT(*)::int AS "count"
    FROM "assets"
    WHERE "asset_application_id" IS NOT NULL
      AND "asset_account_id" IS NULL
      AND "asset_connection_id" IS NULL
  `;

  return {
    assets: assetRows[0]?.count ?? 0,
  };
}

/** Deletes application-only assets; legacy application grants are intentionally discarded. */
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set.');
  }

  const applyChanges = process.argv.includes('--apply');
  const counts = await getApplicationAssetCleanupCounts();
  console.log(`Application-only asset rows: ${counts.assets}`);

  if (!applyChanges) {
    console.log('Dry run only. Pass --apply to delete the application-only asset rows.');
    return;
  }

  const deletedAssets = await prisma.$transaction(async (tx) => {
    return tx.$executeRaw`
      DELETE FROM "assets"
      WHERE "asset_application_id" IS NOT NULL
        AND "asset_account_id" IS NULL
        AND "asset_connection_id" IS NULL
    `;
  });

  console.log(`Application-only asset rows deleted: ${deletedAssets}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error('Application asset cleanup failed:', error);
    await prisma.$disconnect();
    process.exitCode = 1;
  });
