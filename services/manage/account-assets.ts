import prisma from '@neup/core/database/prisma';

/** Lists active account assets owned directly by an account, excluding portfolio assets. */
export async function getDirectAccountAssets(accountId: string) {
  return prisma.asset.findMany({
    where: {
      parentAccountId: accountId,
      parentPortfolioId: null,
      type: 'account',
      childAccountId: { not: null },
    },
    orderBy: [{ addedOn: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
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
    },
  });
}

/** Reads one account asset attached directly to an account. */
export async function getDirectAccountAsset(accountId: string, assetId: string) {
  return prisma.asset.findFirst({
    where: {
      id: assetId,
      parentAccountId: accountId,
      parentPortfolioId: null,
      type: 'account',
      childAccountId: { not: null },
    },
    select: {
      id: true,
      status: true,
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
      accessRows: {
        where: { status: 'active' },
        orderBy: [{ assignedOn: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          roleName: true,
          memberAccount: { select: { id: true, displayName: true, accountType: true } },
        },
      },
    },
  });
}

/** Lists application assets attached directly to an account, excluding portfolio assets. */
export async function getDirectAccountApplications(accountId: string) {
  return prisma.asset.findMany({
    where: {
      parentAccountId: accountId,
      parentPortfolioId: null,
      type: 'application',
      childApplicationId: { not: null },
    },
    orderBy: [{ addedOn: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      status: true,
      addedOn: true,
      childApplication: {
        select: { id: true, name: true, description: true, icon: true, status: true },
      },
    },
  });
}

/** Reads one application asset attached directly to an account and its active grants. */
export async function getDirectAccountApplication(accountId: string, assetId: string) {
  return prisma.asset.findFirst({
    where: {
      id: assetId,
      parentAccountId: accountId,
      parentPortfolioId: null,
      type: 'application',
      childApplicationId: { not: null },
    },
    select: {
      id: true,
      status: true,
      childApplication: {
        select: { id: true, name: true, description: true, icon: true, status: true },
      },
      accessRows: {
        where: { status: 'active' },
        orderBy: [{ assignedOn: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          roleName: true,
          memberAccount: { select: { id: true, displayName: true, accountType: true } },
        },
      },
    },
  });
}
