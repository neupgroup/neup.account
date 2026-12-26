'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@neup/core/database/prisma';
import { Prisma } from '@neup/core/database/prisma';
import { getPersonalAccountId } from '@/services/account/verify';

type PortfolioRole = 'owner' | 'manager' | 'member';

/** Checks the active portfolio role for the signed-in account. */
async function getPortfolioActor(portfolioId: string, accountId: string) {
  const portfolio = await prisma.portfolio.findUnique({
    where: { id: portfolioId },
    select: {
      id: true,
      accountId: true,
      members: {
        where: { childAccountId: accountId, status: 'active' },
        select: { id: true, role: true },
        take: 1,
      },
    },
  });
  const member = portfolio?.members[0];
  if (portfolio && member) return { portfolio, member };
  if (portfolio?.accountId === accountId) return { portfolio, member: { id: '', role: 'owner' as const } };
  return null;
}

/** Moves a removed portfolio asset into the remover's account-level assets. */
export async function removePortfolioAccountAsset(portfolioId: string, assetId: string) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const actor = await getPortfolioActor(portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Only portfolio owners and managers can remove accounts.' };
  }

  const movedAccountId = await prisma.$transaction(async (transaction) => {
    const asset = await transaction.asset.findFirst({
      where: { id: assetId, parentPortfolioId: portfolioId, type: 'account', childAccountId: { not: null } },
      select: { id: true, childAccountId: true, status: true, addedOn: true },
    });
    if (!asset?.childAccountId) return null;

    const accountMember = await transaction.member.findFirst({
      where: { parentAccountId: accountId, childAccountId: accountId },
      select: { id: true },
    });
    let accountMemberId = accountMember?.id;
    if (accountMember) {
      await transaction.member.update({ where: { id: accountMember.id }, data: { status: 'active', role: 'owner' } });
    } else {
      const createdAccountMember = await transaction.member.create({
        data: {
          parentAccountId: accountId,
          childAccountId: accountId,
          status: 'active',
          role: 'owner',
          details: {},
          addedOn: new Date(),
        },
        select: { id: true },
      });
      accountMemberId = createdAccountMember.id;
    }
    if (!accountMemberId) throw new Error('Could not ensure the account owner membership.');

    const existingAccountAsset = await transaction.asset.findFirst({
      where: {
        parentAccountId: accountId,
        type: 'account',
        childAccountId: asset.childAccountId,
      },
      select: { id: true },
    });
    const destinationAssetId = existingAccountAsset?.id ?? asset.id;
    if (existingAccountAsset) {
      await transaction.asset.delete({ where: { id: asset.id } });
    } else {
      await transaction.access.deleteMany({ where: { assetId: asset.id } });
      await transaction.asset.update({
        where: { id: asset.id },
        data: {
          parentPortfolioId: null,
          parentAccountId: accountId,
          status: asset.status,
          addedOn: asset.addedOn,
        },
      });
    }

    const defaultRole = await transaction.role.findUnique({
      where: { id: 'individual-default-neup-account' },
      select: { id: true, name: true, permissions: true },
    });
    if (!defaultRole) throw new Error('The default account role is unavailable.');

    const existingOwnerGrant = await transaction.access.findFirst({
      where: {
        memberId: accountMemberId,
        assetId: destinationAssetId,
        parentAccountId: accountId,
      },
      select: { id: true },
    });
    if (!existingOwnerGrant) {
      await transaction.access.create({
        data: {
          memberId: accountMemberId,
          memberAccountId: accountId,
          assetId: destinationAssetId,
          assetAccountId: asset.childAccountId,
          parentPortfolioId: null,
          parentAccountId: accountId,
          roleId: defaultRole.id,
          roleName: defaultRole.name,
          permissions: defaultRole.permissions as Prisma.InputJsonValue,
        },
      });
    }
    return asset.childAccountId;
  });
  if (!movedAccountId) return { success: false, error: 'This account is no longer in the portfolio.' };

  revalidatePath('/access/portfolios');
  revalidatePath('/access');
  revalidatePath(`/access/portfolios/${encodeURIComponent(portfolioId)}/accounts`);
  revalidatePath(`/access/portfolios/${encodeURIComponent(portfolioId)}/accounts/${encodeURIComponent(movedAccountId)}`);
  return { success: true };
}

/** Assigns an account asset to an active portfolio member at an allowed role. */
export async function assignPortfolioAccountAsset(input: {
  portfolioId: string;
  assetAccountId: string;
  memberAccountId: string;
  role: PortfolioRole;
}) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const actor = await getPortfolioActor(input.portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Only portfolio owners and managers can assign accounts.' };
  }
  if (input.role !== 'member' && actor.member.role !== 'owner') {
    return { success: false, error: 'Managers can assign the member role only.' };
  }
  if (input.memberAccountId === accountId && actor.member.role !== 'owner') {
    return { success: false, error: 'Only portfolio owners can assign an account to themselves.' };
  }

  const [asset, targetMember] = await Promise.all([
    prisma.asset.findFirst({
      where: { parentPortfolioId: input.portfolioId, type: 'account', childAccountId: input.assetAccountId },
      select: { id: true },
    }),
    prisma.member.findFirst({
      where: { parentPortfolioId: input.portfolioId, childAccountId: input.memberAccountId, status: 'active' },
      select: { id: true, role: true },
    }),
  ]);
  if (!asset) return { success: false, error: 'This account is no longer in the portfolio.' };
  if (!targetMember) return { success: false, error: 'Choose an active member of this portfolio.' };

  await prisma.$transaction(async (transaction) => {
    await transaction.member.update({ where: { id: targetMember.id }, data: { role: input.role } });
    const existingGrant = await transaction.access.findFirst({
      where: { memberId: targetMember.id, assetId: asset.id, parentPortfolioId: input.portfolioId },
      select: { id: true },
    });
    if (!existingGrant) {
      await transaction.access.create({
        data: {
          memberId: targetMember.id,
          memberAccountId: input.memberAccountId,
          assetId: asset.id,
          assetAccountId: input.assetAccountId,
          parentPortfolioId: input.portfolioId,
          parentAccountId: accountId,
          roleId: 'individual-default-neup-account',
          roleName: 'individual.default',
          permissions: [] as Prisma.InputJsonValue,
          details: { portfolioMemberRole: input.role },
        },
      });
    }
  });

  revalidatePath('/access');
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/accounts/${encodeURIComponent(input.assetAccountId)}`);
  return { success: true };
}

/** Grants selected portfolio assets to an active portfolio member. */
export async function assignPortfolioAssetsToMember(input: {
  portfolioId: string;
  memberId: string;
  assetIds: string[];
}) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const assetIds = [...new Set(input.assetIds)];
  if (assetIds.length === 0) return { success: false, error: 'Select at least one asset.' };

  const [targetMember, assets, defaultRole] = await Promise.all([
    prisma.member.findFirst({
      where: { id: input.memberId, parentPortfolioId: input.portfolioId, status: 'active' },
      select: { id: true, childAccountId: true },
    }),
    prisma.asset.findMany({
      where: { id: { in: assetIds }, parentPortfolioId: input.portfolioId, status: 'active' },
      select: {
        id: true,
        type: true,
        childAccountId: true,
        childApplicationId: true,
        childConnection: { select: { accountId: true } },
      },
    }),
    prisma.role.findUnique({
      where: { id: 'individual-default-neup-account' },
      select: { id: true, name: true, permissions: true },
    }),
  ]);
  if (!targetMember) return { success: false, error: 'This portfolio member is no longer active.' };
  if (assets.length !== assetIds.length) return { success: false, error: 'One or more selected assets are no longer in this portfolio.' };
  if (!defaultRole) return { success: false, error: 'The default access role is unavailable.' };

  await prisma.$transaction(async (transaction) => {
    for (const asset of assets) {
      const existingGrant = await transaction.access.findFirst({
        where: { parentPortfolioId: input.portfolioId, memberId: targetMember.id, assetId: asset.id },
        select: { id: true, status: true },
      });
      if (existingGrant) {
        if (existingGrant.status !== 'active') {
          await transaction.access.update({
            where: { id: existingGrant.id },
            data: { status: 'active', roleId: defaultRole.id, roleName: defaultRole.name, permissions: defaultRole.permissions as Prisma.InputJsonValue },
          });
        }
        continue;
      }
      await transaction.access.create({
        data: {
          memberId: targetMember.id,
          memberAccountId: targetMember.childAccountId,
          assetId: asset.id,
          assetAccountId: asset.childAccountId,
          assetApplicationId: asset.childApplicationId,
          assetConnectionId: asset.childConnection?.accountId ?? null,
          parentPortfolioId: input.portfolioId,
          parentAccountId: accountId,
          roleId: defaultRole.id,
          roleName: defaultRole.name,
          permissions: defaultRole.permissions as Prisma.InputJsonValue,
        },
      });
    }
  });

  revalidatePath('/access');
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/members/${encodeURIComponent(input.memberId)}`);
  return { success: true };
}

/** Grants one portfolio application asset to selected active portfolio members. */
export async function assignPortfolioApplicationToMembers(input: {
  portfolioId: string;
  assetId: string;
  memberIds: string[];
}) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const actor = await getPortfolioActor(input.portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Only portfolio owners and managers can assign application access.' };
  }

  const memberIds = [...new Set(input.memberIds)];
  if (memberIds.length === 0) return { success: false, error: 'Select at least one member.' };

  const [members, asset, defaultRole] = await Promise.all([
    prisma.member.findMany({
      where: { id: { in: memberIds }, parentPortfolioId: input.portfolioId, status: 'active' },
      select: { id: true, childAccountId: true },
    }),
    prisma.asset.findFirst({
      where: { id: input.assetId, parentPortfolioId: input.portfolioId, type: 'application', status: 'active' },
      select: { id: true, childApplicationId: true },
    }),
    prisma.role.findUnique({
      where: { id: 'individual-default-neup-account' },
      select: { id: true, name: true, permissions: true },
    }),
  ]);
  if (members.length !== memberIds.length) return { success: false, error: 'One or more selected members are no longer active.' };
  if (!asset) return { success: false, error: 'This application is no longer in the portfolio.' };
  if (!defaultRole) return { success: false, error: 'The default access role is unavailable.' };

  await prisma.$transaction(async (transaction) => {
    for (const member of members) {
      const existingGrant = await transaction.access.findFirst({
        where: { parentPortfolioId: input.portfolioId, memberId: member.id, assetId: asset.id },
        select: { id: true, status: true },
      });
      if (existingGrant) {
        if (existingGrant.status !== 'active') {
          await transaction.access.update({
            where: { id: existingGrant.id },
            data: { status: 'active', roleId: defaultRole.id, roleName: defaultRole.name, permissions: defaultRole.permissions as Prisma.InputJsonValue },
          });
        }
        continue;
      }
      await transaction.access.create({
        data: {
          memberId: member.id,
          memberAccountId: member.childAccountId,
          assetId: asset.id,
          assetApplicationId: asset.childApplicationId,
          parentPortfolioId: input.portfolioId,
          parentAccountId: accountId,
          roleId: defaultRole.id,
          roleName: defaultRole.name,
          permissions: defaultRole.permissions as Prisma.InputJsonValue,
        },
      });
    }
  });

  revalidatePath(`/access/portfolio/${encodeURIComponent(input.portfolioId)}/applications/${encodeURIComponent(asset.id)}`);
  for (const member of members) {
    revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/members/${encodeURIComponent(member.id)}`);
  }
  return { success: true };
}

/** Removes one member's active access grants for a single portfolio asset. */
export async function removePortfolioAssetAccessForMember(portfolioId: string, memberId: string, assetId: string) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const actor = await getPortfolioActor(portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Only portfolio owners and managers can remove asset access.' };
  }

  const [targetMember, asset] = await Promise.all([
    prisma.member.findFirst({
      where: { id: memberId, parentPortfolioId: portfolioId, status: 'active' },
      select: { id: true },
    }),
    prisma.asset.findFirst({
      where: { id: assetId, parentPortfolioId: portfolioId, status: 'active' },
      select: { id: true },
    }),
  ]);
  if (!targetMember || !asset) return { success: false, error: 'The member or portfolio asset is no longer available.' };

  const result = await prisma.access.deleteMany({
    where: { parentPortfolioId: portfolioId, memberId: targetMember.id, assetId: asset.id },
  });
  if (result.count === 0) return { success: false, error: 'This member no longer has access to the asset.' };

  revalidatePath('/access');
  revalidatePath(`/access/portfolios/${encodeURIComponent(portfolioId)}/members/${encodeURIComponent(memberId)}`);
  revalidatePath(`/access/portfolio/${encodeURIComponent(portfolioId)}/assignment`);
  return { success: true };
}

/** Updates a portfolio member role under owner and manager role rules. */
export async function updatePortfolioMemberRole(input: {
  portfolioId: string;
  memberId: string;
  role: PortfolioRole;
}) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };
  if (!['owner', 'manager', 'member'].includes(input.role)) return { success: false, error: 'Select a valid portfolio role.' };

  const actor = await getPortfolioActor(input.portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Members cannot change portfolio roles.' };
  }
  if (actor.member.role === 'manager' && input.role === 'owner') {
    return { success: false, error: 'Managers cannot assign the owner role.' };
  }

  const target = await prisma.member.findFirst({
    where: { id: input.memberId, parentPortfolioId: input.portfolioId, status: 'active' },
    select: { id: true, role: true },
  });
  if (!target) return { success: false, error: 'This portfolio member is no longer active.' };
  if (actor.member.role === 'manager' && target.role === 'owner') {
    return { success: false, error: 'Managers cannot change an owner role.' };
  }
  if (target.role === input.role) return { success: true };

  const updated = await prisma.$transaction(async (transaction) => {
    if (target.role === 'owner' && input.role !== 'owner') {
      const otherOwners = await transaction.member.count({
        where: {
          parentPortfolioId: input.portfolioId,
          status: 'active',
          role: 'owner',
          id: { not: target.id },
        },
      });
      if (otherOwners === 0) return false;
    }
    await transaction.member.update({ where: { id: target.id }, data: { role: input.role } });
    return true;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (!updated) return { success: false, error: 'The portfolio must have at least one active owner.' };

  revalidatePath('/access/portfolios');
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/members`);
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/members/${encodeURIComponent(input.memberId)}`);
  return { success: true };
}

/** Removes a portfolio member if the caller's role allows it and an owner remains. */
export async function removePortfolioMemberFromPortfolio(portfolioId: string, memberId: string) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to manage this portfolio.' };

  const actor = await getPortfolioActor(portfolioId, accountId);
  if (!actor || !['owner', 'manager'].includes(actor.member.role)) {
    return { success: false, error: 'Members cannot remove portfolio members.' };
  }
  const target = await prisma.member.findFirst({
    where: { id: memberId, parentPortfolioId: portfolioId, status: 'active' },
    select: { id: true, role: true },
  });
  if (!target) return { success: false, error: 'This portfolio member is no longer active.' };
  if (actor.member.role === 'manager' && target.role === 'owner') {
    return { success: false, error: 'Managers cannot remove an owner.' };
  }

  const removed = await prisma.$transaction(async (transaction) => {
    if (target.role === 'owner') {
      const otherOwners = await transaction.member.count({
        where: {
          parentPortfolioId: portfolioId,
          status: 'active',
          role: 'owner',
          id: { not: target.id },
        },
      });
      if (otherOwners === 0) return false;
    }
    await transaction.member.delete({ where: { id: target.id } });
    return true;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (!removed) return { success: false, error: 'The portfolio must have at least one active owner.' };

  revalidatePath('/access');
  revalidatePath('/access/portfolios');
  revalidatePath(`/access/portfolios/${encodeURIComponent(portfolioId)}/members`);
  return { success: true };
}
