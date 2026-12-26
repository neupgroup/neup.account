import prisma from '@neup/core/database/prisma';

/** Returns active portfolio grants for one asset, grouped by active portfolio members. */
export async function getPortfolioAssetAccess(portfolioId: string, assetId: string) {
  return prisma.access.findMany({
    where: { parentPortfolioId: portfolioId, assetId, status: 'active', member: { status: 'active' } },
    orderBy: [{ assignedOn: 'asc' }, { id: 'asc' }],
    select: { memberId: true, roleName: true, role: { select: { name: true } } },
  });
}

/** Returns active portfolio-scoped Access grants for one portfolio member. */
export async function getPortfolioMemberAccess(portfolioId: string, memberId: string, assetId?: string) {
  return prisma.access.findMany({
    where: {
      parentPortfolioId: portfolioId,
      memberId,
      ...(assetId ? { assetId } : {}),
      status: 'active',
    },
    orderBy: [{ assignedOn: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      assetId: true,
      roleName: true,
      role: { select: { name: true } },
      assetAccount: {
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
      assetApplication: { select: { id: true, name: true, description: true, icon: true } },
      assetConnection: { select: { id: true, displayName: true, displayImage: true, accountType: true, details: true } },
    },
  });
}
