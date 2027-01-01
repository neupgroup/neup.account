import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';

export type AuthorizeChoice = {
  id: string;
  name: string;
  image: string | null;
  type: 'account';
  role?: string;
};

/** Returns account profiles available to the signed-in account. */
export async function getAuthorizePageData() {
  const session = await getActiveSession();
  if (!session) return { signedIn: false, choices: [] as AuthorizeChoice[] };

  const memberships = await prisma.member.findMany({
    where: { accountId: session.accountId, status: 'active' },
    select: { id: true, parentAccountId: true, role: true },
  });
  const groupIds = memberships.map((membership) => membership.parentAccountId);
  const elevatedGroupIds = memberships
    .filter((membership) => ['owner', 'manager', 'guardian', 'administrator'].includes(membership.role))
    .map((membership) => membership.parentAccountId);
  const [grantedAccounts, groupAssets, ownAccount] = await Promise.all([
    prisma.accessAccount.findMany({
      where: {
        parentId: { in: groupIds },
        memberAccountId: session.accountId,
        OR: [{ isTemporary: null }, { isTemporary: { gt: new Date() } }],
      },
      select: { assetAccount: { select: { id: true, displayName: true, displayImage: true } }, role: true },
    }),
    prisma.asset.findMany({
      where: { parentAccountId: { in: elevatedGroupIds }, status: 'active' },
      select: {
        childAccount: { select: { id: true, displayName: true, displayImage: true } },
      },
    }),
    prisma.account.findUnique({
      where: { id: session.accountId },
      select: { id: true, displayName: true, displayImage: true },
    }),
  ]);
  const accountChoices = new Map<string, AuthorizeChoice>();
  if (ownAccount) accountChoices.set(ownAccount.id, { id: ownAccount.id, name: ownAccount.displayName || 'My account', image: ownAccount.displayImage, type: 'account', role: 'self' });

  for (const grant of grantedAccounts) {
    accountChoices.set(grant.assetAccount.id, {
      id: grant.assetAccount.id,
      name: grant.assetAccount.displayName || 'Account',
      image: grant.assetAccount.displayImage,
      type: 'account',
      role: grant.role,
    });
  }
  for (const asset of groupAssets) {
    if (!asset.childAccount) continue;
    accountChoices.set(asset.childAccount.id, {
      id: asset.childAccount.id,
      name: asset.childAccount.displayName || 'Account',
      image: asset.childAccount.displayImage,
      type: 'account',
      role: 'group manager',
    });
  }

  return { signedIn: true, choices: [...accountChoices.values()] };
}
