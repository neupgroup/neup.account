import 'dotenv/config';
import prisma from '@neup/core/database/prisma';

const TARGET_NEUP_ID = 'neupkishor';

/** Finds neupkishor's primary account and adds all global brand and application assets to its primary portfolio. */
async function grantGlobalAssetsToPrimaryPortfolio() {
  await prisma.$transaction(async (transaction) => {
    const assetTable = await transaction.$queryRaw<Array<{ table_name: string | null }>>`
      SELECT to_regclass('public.assets')::text AS table_name
    `;
    if (!assetTable[0]?.table_name) {
      throw new Error('The assets table is not present. Apply the portfolio assets migration first.');
    }

    const neupId = await transaction.neupId.findFirst({
      where: {
        OR: [{ id: TARGET_NEUP_ID }, { neupId: TARGET_NEUP_ID }],
        isPrimary: true,
      },
      select: { accountId: true },
    });
    if (!neupId) throw new Error(`Primary NeupID ${TARGET_NEUP_ID} was not found.`);

    const portfolio = await transaction.portfolio.findUnique({
      where: { accountId: neupId.accountId },
      select: { id: true, name: true, accountId: true },
    });
    if (!portfolio) throw new Error(`No primary portfolio exists for NeupID ${TARGET_NEUP_ID}.`);

    const [brandAccounts, applications, existingAssets] = await Promise.all([
      transaction.account.findMany({ where: { accountType: 'brand' }, select: { id: true } }),
      transaction.application.findMany({ select: { id: true } }),
      transaction.asset.findMany({
        where: { parentPortfolioId: portfolio.id },
        select: { type: true, childAccountId: true, childApplicationId: true },
      }),
    ]);

    const existingAccountIds = new Set(
      existingAssets.flatMap((asset) => asset.type === 'account' && asset.childAccountId ? [asset.childAccountId] : []),
    );
    const existingApplicationIds = new Set(
      existingAssets.flatMap((asset) => asset.type === 'application' && asset.childApplicationId ? [asset.childApplicationId] : []),
    );
    const assetRows = [
      ...brandAccounts
        .filter((account) => !existingAccountIds.has(account.id))
        .map((account) => ({ parentPortfolioId: portfolio.id, parentAccountId: portfolio.accountId, type: 'account' as const, childAccountId: account.id })),
      ...applications
        .filter((application) => !existingApplicationIds.has(application.id))
        .map((application) => ({ parentPortfolioId: portfolio.id, parentAccountId: portfolio.accountId, type: 'application' as const, childApplicationId: application.id })),
    ];

    if (assetRows.length > 0) {
      await transaction.asset.createMany({ data: assetRows });
    }

    console.info(JSON.stringify({
      portfolio: portfolio.name,
      portfolioId: portfolio.id,
      brandAccountsFound: brandAccounts.length,
      applicationsFound: applications.length,
      brandAccountsAdded: brandAccounts.filter((account) => !existingAccountIds.has(account.id)).length,
      applicationsAdded: applications.filter((application) => !existingApplicationIds.has(application.id)).length,
      alreadyPresent: existingAssets.length,
    }));
  });
}

/** Runs the one-time grant and closes the Prisma connection. */
async function main() {
  try {
    await grantGlobalAssetsToPrimaryPortfolio();
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Granting global brand and application assets failed.', error);
  process.exitCode = 1;
});
