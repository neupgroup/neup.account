import prisma from '@neup/core/database/prisma';

/** Returns portfolios where the account has an active portfolio membership. */
export async function getAccountPortfolios(accountId: string) {
  return prisma.portfolio.findMany({
    where: {
      OR: [
        { accountId },
        { members: { some: { childAccountId: accountId, status: 'active' } } },
      ],
    },
    select: {
      id: true,
      name: true,
      createdOn: true,
      accountId: true,
      _count: { select: { assets: true, members: true } },
    },
    orderBy: [{ createdOn: 'desc' }, { id: 'asc' }],
  });
}

/** Returns portfolio assets and members for an active portfolio member. */
export async function getAccountPortfolio(accountId: string, portfolioId: string) {
  return prisma.portfolio.findFirst({
    where: {
      id: portfolioId,
      OR: [
        { accountId },
        { members: { some: { childAccountId: accountId, status: 'active' } } },
      ],
    },
    select: {
      id: true,
      name: true,
      createdOn: true,
      accountId: true,
      assets: {
        orderBy: [{ addedOn: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          type: true,
          status: true,
          addedOn: true,
          childAccount: {
            select: {
              id: true,
              displayName: true,
              displayImage: true,
              details: true,
              accountType: true,
              brandProfile: { select: { brandName: true } },
              individualProfile: { select: { firstName: true, lastName: true, details: true } },
            },
          },
          childApplication: { select: { id: true, name: true, description: true, icon: true } },
          childConnection: {
            select: {
              id: true,
              account: { select: { id: true, displayName: true } },
              application: { select: { id: true, name: true, icon: true } },
            },
          },
        },
      },
      members: {
        orderBy: [{ addedOn: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          status: true,
          role: true,
          addedOn: true,
          childAccount: {
            select: {
              id: true,
              displayName: true,
              displayImage: true,
              details: true,
              accountType: true,
              brandProfile: { select: { brandName: true } },
              individualProfile: { select: { firstName: true, lastName: true, details: true } },
            },
          },
        },
      },
    },
  });
}

/** Resolves an explicitly selected portfolio or the account's primary portfolio. */
export async function getSelectedAccountPortfolio(accountId: string, requestedPortfolioId?: string) {
  const portfolios = await getAccountPortfolios(accountId);
  const selected = requestedPortfolioId
    ? portfolios.find((portfolio) => portfolio.id === requestedPortfolioId)
    : portfolios.find((portfolio) => portfolio.accountId === accountId) ?? portfolios[0];

  if (!selected) return null;
  return getAccountPortfolio(accountId, selected.id);
}
