import 'dotenv/config';
import prisma from '@neup/core/database/prisma';
import { ensureAutomaticPortfolio } from '../../services/manage/portfolios/automatic';

/** Adds missing account and application records to their owning portfolios. */
async function backfillAssets() {
  const accounts = await prisma.account.findMany({
    where: { accountType: { in: ['individual', 'brand', 'subbrand', 'dependent'] } },
    select: { id: true, displayName: true },
  });

  let created = 0;
  for (const account of accounts) {
    const portfolio = await ensureAutomaticPortfolio(account.id, account.displayName ? `${account.displayName}'s Portfolio` : 'Portfolio');
    const existing = await prisma.asset.findFirst({
      where: { parentPortfolioId: portfolio.id, type: 'account', childAccountId: account.id },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.asset.create({
      data: { parentPortfolioId: portfolio.id, parentAccountId: account.id, type: 'account', childAccountId: account.id },
    });
    created += 1;
  }

  const applications = await prisma.application.findMany({
    where: { developer: { not: null } },
    select: { id: true, developer: true },
  });
  for (const application of applications) {
    if (!application.developer) continue;
    const account = await prisma.account.findUnique({ where: { id: application.developer }, select: { displayName: true } });
    const portfolio = await ensureAutomaticPortfolio(
      application.developer,
      account?.displayName ? `${account.displayName}'s Portfolio` : 'Portfolio',
    );
    const existing = await prisma.asset.findFirst({
      where: { parentPortfolioId: portfolio.id, type: 'application', childApplicationId: application.id },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.asset.create({
      data: { parentPortfolioId: portfolio.id, parentAccountId: application.developer, type: 'application', childApplicationId: application.id },
    });
    created += 1;
  }

  console.info(`Created ${created} portfolio asset row(s).`);
}

/** Runs the portfolio asset backfill and closes Prisma. */
async function main() {
  try {
    await backfillAssets();
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error('Portfolio asset backfill failed.', error);
  process.exitCode = 1;
});
