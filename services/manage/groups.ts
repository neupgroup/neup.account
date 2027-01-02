"use server";

import prisma from "@neup/core/database/prisma";
import { getPersonalAccountId } from "@/services/account/verify";
import { getWorkingProfile } from "@/services/account/access-profile-context";
import { getUserProfile } from "@/services/user";
import { logError } from "@/services/error-logger";
import { revalidatePath } from "next/cache";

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

/** Builds the visible identity for the account a group was made for. */
function getMadeForAccountIdentity(
  account: {
    displayName: string | null;
    displayImage: string | null;
    brandProfile: { brandName: string | null } | null;
  } | null,
) {
  const accountName = account?.brandProfile?.brandName || account?.displayName;
  return {
    name: accountName ? `${accountName}'s Group` : null,
    image: account?.displayImage ?? null,
  };
}

/** Returns every active group membership held directly by the signed-in account. */
export async function getJoinedGroups(
  requestedWorkingProfile?: string | null,
): Promise<JoinedGroup[]> {
  const accountId = await getPersonalAccountId();
  if (!accountId) return [];
  const workingProfileId = await getWorkingProfile(
    requestedWorkingProfile,
    accountId,
  );
  const identityAccountIds = new Set(
    [accountId, workingProfileId].filter((id): id is string => Boolean(id)),
  );
  const memberships = await prisma.member.findMany({
    where: { accountId, status: "active" },
    orderBy: { addedOn: "desc" },
    select: { parentAccountId: true, role: true, addedOn: true },
  });
  const groups = await Promise.all(
    memberships.map(async (membership) => {
      const group = await prisma.group.findUnique({
        where: { id: membership.parentAccountId },
        select: {
          accountId: true,
          madeForAccount: {
            select: {
              displayName: true,
              displayImage: true,
              brandProfile: { select: { brandName: true } },
            },
          },
          parentMembers: {
            where: {
              role: {
                in: [
                  "self",
                  "owner",
                  "ownerDependent",
                  "guardian",
                  "dependent",
                ],
              },
            },
            orderBy: { addedOn: "asc" },
            take: 1,
            select: {
              individualProfile: {
                select: {
                  account: {
                    select: {
                      displayName: true,
                      displayImage: true,
                      brandProfile: { select: { brandName: true } },
                    },
                  },
                },
              },
            },
          },
          parentAssets: {
            where: {
              childAccount: {
                is: { accountType: { in: ["brand", "subbrand"] } },
              },
            },
            orderBy: { addedOn: "asc" },
            take: 1,
            select: {
              childAccount: {
                select: {
                  displayName: true,
                  displayImage: true,
                  brandProfile: { select: { brandName: true } },
                },
              },
            },
          },
        },
      });
      const madeForIdentity = getMadeForAccountIdentity(
        group?.madeForAccount ?? null,
      );
      const linkedBrandAccount = group?.parentAssets[0]?.childAccount;
      const memberAccount = group?.parentMembers[0]?.individualProfile.account;
      return {
        id: membership.parentAccountId,
        name:
          madeForIdentity.name ||
          linkedBrandAccount?.brandProfile?.brandName ||
          linkedBrandAccount?.displayName ||
          memberAccount?.displayName ||
          "Unnamed group",
        image:
          madeForIdentity.image ??
          linkedBrandAccount?.displayImage ??
          memberAccount?.displayImage ??
          null,
        role: membership.role,
        joinedAt: membership.addedOn,
        isOwnGroup: Boolean(
          group?.accountId && identityAccountIds.has(group.accountId),
        ),
      };
    }),
  );
  return groups.sort(
    (left, right) =>
      Number(right.isOwnGroup) - Number(left.isOwnGroup) ||
      right.joinedAt.getTime() - left.joinedAt.getTime(),
  );
}

/** Returns a group roster only when the signed-in account has an active direct membership. */
export async function getJoinedGroupDetail(
  groupId: string,
  requestedWorkingProfile?: string | null,
): Promise<JoinedGroupDetail | null> {
  const accountId = await getPersonalAccountId();
  if (!accountId) return null;
  const workingProfileId = await getWorkingProfile(
    requestedWorkingProfile,
    accountId,
  );
  const identityAccountIds = new Set(
    [accountId, workingProfileId].filter((id): id is string => Boolean(id)),
  );
  const membership = await prisma.member.findFirst({
    where: { parentAccountId: groupId, accountId, status: "active" },
    select: { role: true, addedOn: true },
  });
  if (!membership) return null;

  const [groupRecord, members] = await Promise.all([
    prisma.group.findUnique({
      where: { id: groupId },
      select: {
        type: true,
        accountId: true,
        madeForAccount: {
          select: {
            displayName: true,
            displayImage: true,
            brandProfile: { select: { brandName: true } },
          },
        },
        parentMembers: {
          where: {
            role: {
              in: ["self", "owner", "ownerDependent", "guardian", "dependent"],
            },
          },
          orderBy: { addedOn: "asc" },
          take: 1,
          select: { accountId: true },
        },
        parentAssets: {
          where: {
            childAccount: {
              is: { accountType: { in: ["brand", "subbrand"] } },
            },
          },
          orderBy: { addedOn: "asc" },
          take: 1,
          select: {
            childAccount: {
              select: {
                displayName: true,
                displayImage: true,
                brandProfile: { select: { brandName: true } },
              },
            },
          },
        },
      },
    }),
    prisma.member.findMany({
      where: { parentAccountId: groupId, status: "active" },
      orderBy: [{ role: "asc" }, { addedOn: "asc" }],
      select: { accountId: true, role: true, addedOn: true },
    }),
  ]);
  if (!groupRecord) return null;
  const groupOwnerId = groupRecord.parentMembers[0]?.accountId ?? accountId;
  const groupProfile = await getUserProfile(groupOwnerId);
  const brandAccount = groupRecord.parentAssets[0]?.childAccount;
  const madeForIdentity = getMadeForAccountIdentity(groupRecord.madeForAccount);

  const roster = await Promise.all(
    members.map(async (member): Promise<GroupRosterMember> => {
      const profile = await getUserProfile(member.accountId);
      return {
        accountId: member.accountId,
        name:
          profile?.nameDisplay ||
          [profile?.nameFirst, profile?.nameLast].filter(Boolean).join(" ") ||
          "Unnamed member",
        image: profile?.accountPhoto ?? null,
        role: member.role,
        joinedAt: member.addedOn,
        isCurrentUser: member.accountId === accountId,
      };
    }),
  );
  return {
    group: {
      id: groupId,
      name:
        madeForIdentity.name ||
        brandAccount?.brandProfile?.brandName ||
        brandAccount?.displayName ||
        groupProfile?.nameDisplay ||
        [groupProfile?.nameFirst, groupProfile?.nameLast]
          .filter(Boolean)
          .join(" ") ||
        "Unnamed group",
      image:
        madeForIdentity.image ??
        brandAccount?.displayImage ??
        groupProfile?.accountPhoto ??
        null,
      role: membership.role,
      joinedAt: membership.addedOn,
      isOwnGroup: Boolean(
        groupRecord.accountId && identityAccountIds.has(groupRecord.accountId),
      ),
    },
    members: roster,
    currentMemberCanLeave: ![
      "self",
      "owner",
      "ownerDependent",
      "guardian",
      "dependent",
    ].includes(membership.role),
  };
}

/** Removes the signed-in account's own active membership when it is not protected. */
export async function leaveJoinedGroup(
  groupId: string,
): Promise<{ success: boolean; error?: string }> {
  const accountId = await getPersonalAccountId();
  if (!accountId)
    return { success: false, error: "Sign in to leave this group." };
  try {
    const removed = await prisma.$transaction(async (tx) => {
      const membership = await tx.member.findFirst({
        where: {
          parentAccountId: groupId,
          accountId,
          status: "active",
          role: {
            notIn: ["self", "owner", "ownerDependent", "guardian", "dependent"],
          },
        },
        select: { id: true },
      });
      if (!membership) return false;

      await tx.accessAccount.deleteMany({
        where: {
          parentId: groupId,
          memberId: membership.id,
          memberAccountId: accountId,
        },
      });
      await tx.accessApplication.deleteMany({
        where: { parentId: groupId, memberId: membership.id },
      });
      await tx.accessConnection.deleteMany({
        where: {
          memberAccountId: accountId,
          asset: { parentAccountId: groupId },
        },
      });

      const deleted = await tx.member.deleteMany({
        where: { id: membership.id },
      });
      return deleted.count === 1;
    });
    if (!removed)
      return {
        success: false,
        error: "This group membership cannot be removed.",
      };
    revalidatePath("/access/groups");
    revalidatePath(`/access/groups/${groupId}`);
    revalidatePath("/access");
    return { success: true };
  } catch (error) {
    await logError("database", error, `leaveJoinedGroup:${groupId}`);
    return { success: false, error: "Unable to leave this group right now." };
  }
}
