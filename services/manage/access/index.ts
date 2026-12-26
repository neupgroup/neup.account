import prisma from '@neup/core/database/prisma';
import { getActiveAccountId } from '@/services/account/verify';
import { getUserProfile } from '@/services/user';
import { logError } from '@/services/error-logger';
import { activeAccessWhere } from '@/services/access-model';

/** Member summary returned by the account team page. */
export type DirectMember = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
  roleCount: number;
  isPermanent: boolean;
  status: 'active' | 'invited' | 'on_hold' | 'expired';
};

/** Returns active team members and pending invitations for one account. */
export async function getDirectMembers(
  accountId: string,
  _options: { skipPermissionCheck?: boolean } = {},
): Promise<{ accountName: string; members: DirectMember[] }> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId || activeAccountId !== accountId) {
    return { accountName: accountId, members: [] };
  }

  try {
    const [accountProfile, memberships, invitations] = await Promise.all([
      getUserProfile(accountId),
      prisma.member.findMany({
        where: { parentAccountId: accountId, status: 'active' },
        select: {
          accountId: true,
          accessRows: {
            where: { status: 'active' },
            select: { id: true },
          },
        },
      }),
      prisma.request.findMany({
        where: { action: 'access_invitation', senderId: accountId, status: 'pending' },
        select: { recipientId: true },
      }),
    ]);

    const accountName =
      accountProfile?.nameDisplay ||
      `${accountProfile?.nameFirst ?? ''} ${accountProfile?.nameLast ?? ''}`.trim() ||
      accountId;
    const memberIds = new Set(memberships.map((membership) => membership.accountId));
    const confirmedMembers = await Promise.all(
      memberships.map(async (membership): Promise<DirectMember> => {
        const profile = await getUserProfile(membership.accountId);
        return {
          accountId: membership.accountId,
          displayName:
            profile?.nameDisplay ||
            `${profile?.nameFirst ?? ''} ${profile?.nameLast ?? ''}`.trim() ||
            membership.accountId,
          accountPhoto: profile?.accountPhoto,
          roleCount: membership.accessRows.length,
          isPermanent: true,
          status: 'active',
        };
      }),
    );
    const invitedIds = Array.from(new Set(invitations.map((request) => request.recipientId)))
      .filter((recipientId) => !memberIds.has(recipientId));
    const invitedMembers = await Promise.all(
      invitedIds.map(async (memberId): Promise<DirectMember> => {
        const profile = await getUserProfile(memberId);
        return {
          accountId: memberId,
          displayName:
            profile?.nameDisplay ||
            `${profile?.nameFirst ?? ''} ${profile?.nameLast ?? ''}`.trim() ||
            memberId,
          accountPhoto: profile?.accountPhoto,
          roleCount: 0,
          isPermanent: false,
          status: 'invited',
        };
      }),
    );

    return { accountName, members: [...confirmedMembers, ...invitedMembers] };
  } catch (error) {
    await logError('database', error, `getDirectMembers for ${accountId}`);
    return { accountName: accountId, members: [] };
  }
}

/** Member details and assigned roles for the account assignment page. */
export type DirectMemberDetail = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
  roles: { roleId: string; roleName: string; roleDescription?: string }[];
  membershipStatus: 'active' | 'invited' | 'none';
};

/** Loads one member's account membership, role grants, and invitation state. */
export async function getDirectMemberDetail(
  accessTo: string,
  memberAccountId: string,
  assetId?: string,
): Promise<DirectMemberDetail | null> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId || activeAccountId !== accessTo) return null;

  try {
    const [profile, grants, membership, pendingInvitation] = await Promise.all([
      getUserProfile(memberAccountId),
      prisma.access.findMany({
        where: { parentAccountId: accessTo, memberAccountId, ...(assetId ? { assetId } : {}), ...activeAccessWhere() },
        select: {
          roleId: true,
          role: { select: { name: true, description: true } },
        },
      }),
      prisma.member.findFirst({
        where: { parentAccountId: accessTo, accountId: memberAccountId, status: 'active' },
        select: { id: true },
      }),
      prisma.request.findFirst({
        where: {
          action: 'access_invitation',
          senderId: accessTo,
          recipientId: memberAccountId,
          status: 'pending',
        },
        select: { id: true },
      }),
    ]);

    if (!profile) return null;
    return {
      accountId: memberAccountId,
      displayName:
        profile.nameDisplay ||
        `${profile.nameFirst ?? ''} ${profile.nameLast ?? ''}`.trim() ||
        memberAccountId,
      accountPhoto: profile.accountPhoto,
      membershipStatus: membership ? 'active' : pendingInvitation ? 'invited' : 'none',
      roles: grants.map((grant) => ({
        roleId: grant.roleId,
        roleName: grant.role?.name ?? grant.roleId,
        roleDescription: grant.role?.description ?? undefined,
      })),
    };
  } catch (error) {
    await logError('database', error, `getDirectMemberDetail:${accessTo}:${memberAccountId}`);
    return null;
  }
}

/** Role held by the signed-in account on a managed account. */
export type MyDirectRole = {
  roleId: string;
  roleName: string;
  roleDescription?: string;
  accessTo: string;
  ownerName: string;
};

/** Returns active roles the current account holds on the requested account. */
export async function getMyDirectRoles(
  accessTo: string,
): Promise<{ ownerName: string; myName: string; roles: MyDirectRole[] } | null> {
  try {
    const myAccountId = await getActiveAccountId();
    if (!myAccountId) return null;

    const [ownerProfile, myProfile, grants] = await Promise.all([
      getUserProfile(accessTo),
      getUserProfile(myAccountId),
      prisma.access.findMany({
        where: { parentAccountId: accessTo, memberAccountId: myAccountId, ...activeAccessWhere() },
        select: {
          roleId: true,
          role: { select: { name: true, description: true } },
        },
      }),
    ]);
    if (!ownerProfile) return null;

    const ownerName =
      ownerProfile.nameDisplay ||
      `${ownerProfile.nameFirst ?? ''} ${ownerProfile.nameLast ?? ''}`.trim() ||
      accessTo;
    const myName =
      myProfile?.nameDisplay ||
      `${myProfile?.nameFirst ?? ''} ${myProfile?.nameLast ?? ''}`.trim() ||
      myAccountId;

    return {
      ownerName,
      myName,
      roles: grants.map((grant) => ({
        roleId: grant.roleId,
        roleName: grant.role?.name ?? grant.roleId,
        roleDescription: grant.role?.description ?? undefined,
        accessTo,
        ownerName,
      })),
    };
  } catch (error) {
    await logError('database', error, `getMyDirectRoles:${accessTo}`);
    return null;
  }
}
