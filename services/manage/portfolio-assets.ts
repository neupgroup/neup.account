import prisma, { type AssetType } from '@neup/core/database/prisma';

/** Returns active assets of one type owned directly by an account. */
export async function getAssetsFromAccount(accountId: string, assetType: AssetType) {
  return prisma.asset.findMany({
    where: { parentAccountId: accountId, type: assetType, status: 'active' },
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
          brandProfile: { select: { brandName: true } },
          individualProfile: { select: { firstName: true, lastName: true } },
        },
      },
      childApplication: { select: { id: true, name: true } },
      childConnection: {
        select: {
          id: true,
          account: { select: { id: true, displayName: true } },
          application: { select: { id: true, name: true } },
        },
      },
    },
  });
}

/** Returns active assets of one type contained in a portfolio. */
export async function getAssetsFromPortfolio(portfolioId: string, assetType: AssetType) {
  return prisma.asset.findMany({
    where: { parentPortfolioId: portfolioId, type: assetType, status: 'active' },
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
          brandProfile: { select: { brandName: true } },
          individualProfile: { select: { firstName: true, lastName: true } },
        },
      },
      childApplication: { select: { id: true, name: true } },
      childConnection: {
        select: {
          id: true,
          account: { select: { id: true, displayName: true } },
          application: { select: { id: true, name: true } },
        },
      },
    },
  });
}

/** Returns active portfolio asset grants assigned to a member account. */
export async function getAssignedAssetsFromPortfolio(portfolioId: string, memberAccountId: string) {
  return prisma.access.findMany({
    where: { parentPortfolioId: portfolioId, memberAccountId, status: 'active' },
    orderBy: [{ assignedOn: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      assetId: true,
      asset: {
        select: {
          id: true,
          type: true,
          status: true,
          childAccount: { select: { id: true, displayName: true } },
          childApplication: { select: { id: true, name: true } },
          childConnection: {
            select: {
              id: true,
              account: { select: { id: true, displayName: true } },
              application: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
}

/** Returns active account asset grants assigned to a member account. */
export async function getAssignedAssetsFromAccount(accountId: string, memberAccountId: string) {
  return prisma.access.findMany({
    where: { parentAccountId: accountId, memberAccountId, status: 'active' },
    orderBy: [{ assignedOn: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      assetId: true,
      asset: {
        select: {
          id: true,
          type: true,
          status: true,
          childAccount: { select: { id: true, displayName: true } },
          childApplication: { select: { id: true, name: true } },
          childConnection: {
            select: {
              id: true,
              account: { select: { id: true, displayName: true } },
              application: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
}

/** Returns active portfolio assets without an active grant for the member account. */
export async function getUnassignedAssetsFromPortfolio(portfolioId: string, memberAccountId: string) {
  const [assets, assignedAssets] = await Promise.all([
    prisma.asset.findMany({
      where: { parentPortfolioId: portfolioId, status: 'active' },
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
            brandProfile: { select: { brandName: true } },
            individualProfile: { select: { firstName: true, lastName: true } },
          },
        },
        childApplication: { select: { id: true, name: true } },
        childConnection: {
          select: {
            id: true,
            account: { select: { id: true, displayName: true } },
            application: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.access.findMany({
      where: { parentPortfolioId: portfolioId, memberAccountId, status: 'active' },
      select: { assetId: true },
    }),
  ]);
  const assignedAssetIds = new Set(assignedAssets.map((grant) => grant.assetId));
  return assets.filter((asset) => !assignedAssetIds.has(asset.id));
}

/** Returns active account assets without an active grant for the member account. */
export async function getUnassignedAssetsFromAccount(accountId: string, memberAccountId: string) {
  const [assets, assignedAssets] = await Promise.all([
    prisma.asset.findMany({
      where: { parentAccountId: accountId, status: 'active' },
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
            brandProfile: { select: { brandName: true } },
            individualProfile: { select: { firstName: true, lastName: true } },
          },
        },
        childApplication: { select: { id: true, name: true } },
        childConnection: {
          select: {
            id: true,
            account: { select: { id: true, displayName: true } },
            application: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.access.findMany({
      where: { parentAccountId: accountId, memberAccountId, status: 'active' },
      select: { assetId: true },
    }),
  ]);
  const assignedAssetIds = new Set(assignedAssets.map((grant) => grant.assetId));
  return assets.filter((asset) => !assignedAssetIds.has(asset.id));
}
