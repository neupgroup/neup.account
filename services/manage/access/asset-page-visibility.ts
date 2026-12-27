import prisma from '@neup/core/database/prisma';

export type AssetPageMembershipRole = 'self' | 'owner' | 'guardian' | 'manager' | 'assistant' | 'dependent' | null;

/** Resolves the signed-in account's active membership role in the selected account's group. */
export async function getAssetPageMembershipRole(
  selectedAccountId: string,
  memberAccountId: string,
): Promise<AssetPageMembershipRole> {
  const parentAssets = await prisma.asset.findMany({
    where: { childAccountId: selectedAccountId, status: 'active' },
    select: { parentAccountId: true },
  });
  const parentAccountIds = Array.from(new Set([selectedAccountId, ...parentAssets.map((asset) => asset.parentAccountId)]));
  const memberships = await prisma.member.findMany({
    where: {
      parentAccountId: { in: parentAccountIds },
      accountId: memberAccountId,
      status: 'active',
    },
    select: { role: true },
  });
  const priority: AssetPageMembershipRole[] = ['owner', 'manager', 'guardian', 'self', 'assistant', 'dependent'];
  for (const role of priority) {
    if (memberships.some((membership) => membership.role === role)) return role;
  }
  return null;
}

/** Determines whether the member can see the complete group asset and team lists. */
export function canViewFullAssetGroup(role: AssetPageMembershipRole, selectedAccountId: string, memberAccountId: string) {
  return role === 'owner' || role === 'manager' || (role === 'self' && selectedAccountId === memberAccountId);
}
