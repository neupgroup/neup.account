import 'dotenv/config';
import prisma from '@neup/core/database/prisma';

/** Stops before modifying ownership data if the portfolio foreign key is outdated. */
async function assertPortfolioMemberForeignKey() {
  const references = await prisma.$queryRaw<Array<{ targetTable: string }>>`
    SELECT target_table.relname AS "targetTable"
    FROM pg_constraint constraint_row
    JOIN pg_class source_table ON source_table.oid = constraint_row.conrelid
    JOIN pg_class target_table ON target_table.oid = constraint_row.confrelid
    WHERE source_table.relname = 'portfolio_members'
      AND constraint_row.conname = 'portfolio_members_portfolio_id_fkey'
  `;

  if (references[0]?.targetTable !== 'portfolios') {
    throw new Error('Apply pending Prisma migrations first; portfolio_members.portfolio_id must reference portfolios.id.');
  }
}

/** Moves each distinct application developer into their account portfolio as its owner. */
async function migrateApplicationOwnersToPortfolios() {
  await assertPortfolioMemberForeignKey();
  const owners = await prisma.application.findMany({
    where: { developer: { not: null } },
    distinct: ['developer'],
    select: { developer: true },
  });

  let migratedCount = 0;
  for (const owner of owners) {
    const accountId = owner.developer;
    if (!accountId) continue;

    await prisma.$transaction(async (transaction) => {
      const account = await transaction.account.findUnique({
        where: { id: accountId },
        select: { displayName: true },
      });
      const portfolio = await transaction.portfolio.upsert({
        where: { accountId },
        update: {},
        create: {
          name: account?.displayName ? `${account.displayName}'s Portfolio` : 'Portfolio',
          accountId,
        },
        select: { id: true },
      });

      const existingMembership = await transaction.portfolioMember.findFirst({
        where: {
          portfolioId: portfolio.id,
          accountId,
        },
        select: { id: true },
      });

      if (existingMembership) {
        await transaction.portfolioMember.update({
          where: { id: existingMembership.id },
          data: { status: 'active', role: 'owner' },
        });
      } else {
        await transaction.portfolioMember.create({
          data: {
            portfolioId: portfolio.id,
            accountId,
            status: 'active',
            role: 'owner',
            details: {},
            addedOn: new Date(),
          },
        });
      }
    });
    migratedCount += 1;
  }

  console.info(`Migrated ${migratedCount} application owner account(s) to portfolios.`);
}

/** Runs the one-off migration and always closes the Prisma connection. */
async function run() {
  try {
    await migrateApplicationOwnersToPortfolios();
  } finally {
    await prisma.$disconnect();
  }
}

void run().catch((error: unknown) => {
  console.error('Application owner portfolio migration failed.', error);
  process.exitCode = 1;
});
