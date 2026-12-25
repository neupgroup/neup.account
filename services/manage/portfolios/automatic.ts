import prisma from '@neup/core/database/prisma';

/** Ensures an automatically created portfolio is owned by its account. */
export async function ensureAutomaticPortfolio(accountId: string, name: string) {
  return prisma.$transaction(async (transaction) => {
    const portfolio = await transaction.portfolio.upsert({
      where: { accountId },
      update: {},
      create: { name, accountId },
      select: { id: true },
    });

    const membership = await transaction.member.findFirst({
      where: { parentPortfolioId: portfolio.id, childAccountId: accountId },
      select: { id: true },
    });

    if (membership) {
      await transaction.member.update({
        where: { id: membership.id },
        data: { status: 'active', role: 'owner' },
      });
    } else {
      await transaction.member.create({
        data: {
          parentPortfolioId: portfolio.id,
          childAccountId: accountId,
          status: 'active',
          role: 'owner',
          details: {},
          addedOn: new Date(),
        },
      });
    }

    return portfolio;
  });
}
