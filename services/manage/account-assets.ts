import prisma from '@neup/core/database/prisma';

/** Lists account assets owned directly by an account. */
export async function getDirectAccountAssets(accountId: string, options: { memberAccountId?: string } = {}) {
  return prisma.asset.findMany({
    where: {
      parentAccountId: accountId,
      childAccountId: { not: null },
      ...(options.memberAccountId ? {
        accessRows: { some: { memberAccountId: options.memberAccountId, status: 'active', assetAccountId: { not: null } } },
      } : {}),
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
          memberId: true,
          role: { select: { name: true } },
          memberAccount: { select: { id: true, displayName: true, accountType: true } },
        },
      },
    },
  });
}

/** Reads an account asset by its child account ID and includes its active grants. */
export async function getDirectAccountAssetByChildAccount(accountId: string, childAccountId: string) {
  return prisma.asset.findFirst({
    where: {
      parentAccountId: accountId,
      childAccountId,
    },
    orderBy: [{ addedOn: 'desc' }, { id: 'asc' }],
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
          memberAccountId: true,
          roleId: true,
          role: { select: { name: true } },
          memberAccount: { select: { id: true, displayName: true, accountType: true } },
        },
      },
    },
  });
}

/** Lists application assets attached directly to an account. */
export async function getDirectAccountApplications(accountId: string, options: { memberAccountId?: string } = {}) {
  return prisma.asset.findMany({
    where: {
      parentAccountId: accountId,
      childApplicationId: { not: null },
      ...(options.memberAccountId ? {
        accessRows: { some: { memberAccountId: options.memberAccountId, status: 'active', assetApplicationId: { not: null } } },
      } : {}),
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
          role: { select: { name: true } },
          memberAccount: { select: { id: true, displayName: true, accountType: true } },
        },
      },
    },
  });
}
