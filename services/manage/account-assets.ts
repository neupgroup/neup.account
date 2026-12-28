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
  const applications = await prisma.application.findMany({
    where: {
      groupId: accountId,
      ...(options.memberAccountId ? {
        accessAssignments: { some: { parentId: accountId, member: { accountId: options.memberAccountId } } },
      } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      status: true,
      name: true,
      description: true,
      icon: true,
      createdAt: true,
    },
  });
  return applications.map((application) => ({
    id: application.id,
    status: 'active',
    addedOn: application.createdAt,
    childApplication: application,
  }));
}

/** Reads one application asset attached directly to an account and its active grants. */
export async function getDirectAccountApplication(accountId: string, assetId: string) {
  const application = await prisma.application.findFirst({
    where: {
      id: assetId,
      groupId: accountId,
    },
    select: {
      id: true,
      status: true,
      name: true,
      description: true,
      icon: true,
      createdAt: true,
      accessAssignments: {
        where: { parentId: accountId },
        select: {
          id: true,
          role: { select: { name: true } },
          member: {
            select: {
              account: { select: { id: true, displayName: true, accountType: true } },
            },
          },
        },
      },
    },
  });
  if (!application) return null;
  return {
    id: application.id,
    status: 'active',
    addedOn: application.createdAt,
    childApplication: application,
    accessRows: application.accessAssignments.map((assignment) => ({
      id: assignment.id,
      role: assignment.role,
      memberAccount: assignment.member.account,
    })),
  };
}
