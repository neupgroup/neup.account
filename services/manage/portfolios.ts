import prisma from '@neup/core/database/prisma';

/** Returns portfolios where the account has an active portfolio membership. */
export async function getAccountPortfolios(accountId: string) {
  return prisma.portfolio.findMany({
    where: { members: { some: { accountId, status: 'active' } } },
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

/** Returns one portfolio and its assets and members when the account is an active member. */
export async function getAccountPortfolio(accountId: string, portfolioId: string) {
  return prisma.portfolio.findFirst({
    where: {
      id: portfolioId,
      members: { some: { accountId, status: 'active' } },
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
              accountType: true,
              brandProfile: { select: { brandName: true } },
              individualProfile: { select: { firstName: true, lastName: true } },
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
          account: {
            select: {
              id: true,
              displayName: true,
              accountType: true,
              brandProfile: { select: { brandName: true } },
              individualProfile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
    },
  });
}
