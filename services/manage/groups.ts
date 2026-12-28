'use server';

import prisma from '@neup/core/database/prisma';
import { getPersonalAccountId } from '@/services/account/verify';
import { getUserProfile } from '@/services/user';
import { logError } from '@/services/error-logger';
import { revalidatePath } from 'next/cache';

export type JoinedGroup = {
  id: string;
  name: string;
  image: string | null;
  role: string;
  joinedAt: Date;
  isOwnGroup: boolean;
};

export type GroupRosterMember = {
  accountId: string;
  name: string;
  image: string | null;
  role: string;
  joinedAt: Date;
  isCurrentUser: boolean;
};

export type JoinedGroupDetail = {
  group: JoinedGroup;
  members: GroupRosterMember[];
  currentMemberCanLeave: boolean;
};

/** Returns every active group membership held directly by the signed-in account. */
export async function getJoinedGroups(): Promise<JoinedGroup[]> {
  const accountId = await getPersonalAccountId();
  if (!accountId) return [];
  const memberships = await prisma.member.findMany({
    where: { accountId, status: 'active' },
    orderBy: { addedOn: 'desc' },
    select: {
      parentAccountId: true,
      role: true,
      addedOn: true,
      parentGroup: { select: { account: { select: { displayName: true, displayImage: true, brandProfile: { select: { brandName: true } } } } } },
    },
  });
  return memberships
    .map((membership) => ({
      id: membership.parentAccountId,
      name: membership.parentGroup.account.displayName || membership.parentGroup.account.brandProfile?.brandName || 'Unnamed group',
      image: membership.parentGroup.account.displayImage,
      role: membership.role,
      joinedAt: membership.addedOn,
      isOwnGroup: membership.parentAccountId === accountId,
    }))
    .sort((left, right) => Number(right.isOwnGroup) - Number(left.isOwnGroup) || right.joinedAt.getTime() - left.joinedAt.getTime());
}

/** Returns a group roster only when the signed-in account has an active direct membership. */
export async function getJoinedGroupDetail(groupId: string): Promise<JoinedGroupDetail | null> {
  const accountId = await getPersonalAccountId();
  if (!accountId) return null;
  const membership = await prisma.member.findFirst({
    where: { parentAccountId: groupId, accountId, status: 'active' },
    select: { role: true, addedOn: true },
  });
  if (!membership) return null;

  const [groupProfile, members] = await Promise.all([
    getUserProfile(groupId),
    prisma.member.findMany({
      where: { parentAccountId: groupId, status: 'active' },
      orderBy: [{ role: 'asc' }, { addedOn: 'asc' }],
      select: { accountId: true, role: true, addedOn: true },
    }),
  ]);
  if (!groupProfile) return null;

  const roster = await Promise.all(members.map(async (member): Promise<GroupRosterMember> => {
    const profile = await getUserProfile(member.accountId);
    return {
      accountId: member.accountId,
      name: profile?.nameDisplay || [profile?.nameFirst, profile?.nameLast].filter(Boolean).join(' ') || 'Unnamed member',
      image: profile?.accountPhoto ?? null,
      role: member.role,
      joinedAt: member.addedOn,
      isCurrentUser: member.accountId === accountId,
    };
  }));
  return {
    group: {
      id: groupId,
      name: groupProfile.nameDisplay || [groupProfile.nameFirst, groupProfile.nameLast].filter(Boolean).join(' ') || 'Unnamed group',
      image: groupProfile.accountPhoto ?? null,
      role: membership.role,
      joinedAt: membership.addedOn,
      isOwnGroup: groupId === accountId,
    },
    members: roster,
    currentMemberCanLeave:
      groupId !== accountId && !['self', 'owner', 'guardian', 'dependent'].includes(membership.role),
  };
}

/** Removes the signed-in account's own active membership when it is not protected. */
export async function leaveJoinedGroup(groupId: string): Promise<{ success: boolean; error?: string }> {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false, error: 'Sign in to leave this group.' };
  if (groupId === accountId) return { success: false, error: 'You cannot leave your own account.' };
  try {
    const removed = await prisma.member.deleteMany({
      where: {
        parentAccountId: groupId,
        accountId,
        status: 'active',
        role: { notIn: ['self', 'owner', 'guardian', 'dependent'] },
      },
    });
    if (removed.count !== 1) return { success: false, error: 'This group membership cannot be removed.' };
    await prisma.access.deleteMany({ where: { parentAccountId: groupId, memberAccountId: accountId } });
    revalidatePath('/access/groups');
    revalidatePath(`/access/groups/${groupId}`);
    revalidatePath('/access');
    return { success: true };
  } catch (error) {
    await logError('database', error, `leaveJoinedGroup:${groupId}`);
    return { success: false, error: 'Unable to leave this group right now.' };
  }
}
