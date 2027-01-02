import prisma from "@neup/core/database/prisma";
import { getActiveAccountId } from "@/services/account/verify";
import { getUserProfile } from "@/services/user";
import { logError } from "@/services/error-logger";
import { activeAccessWhere } from "@/services/access-model";
import { getGroupIdForAccount } from "@/services/group-lookup";

export type MemberBasics = {
  name: string;
  image: string | null;
  neupid: string | null;
};

/** Resolves an account's owning group ID for access and membership queries. */
async function getParentGroupId(accountId: string): Promise<string> {
  return (await getGroupIdForAccount(accountId)) ?? accountId;
}

/** Looks up account basics using a members.id value. */
export async function lookupMemberBasics(
  memberId: string,
): Promise<MemberBasics | null> {
  try {
    const member = await prisma.member.findUnique({
      where: { id: memberId },
      select: {
        individualProfile: {
          select: {
            firstName: true,
            lastName: true,
            account: {
              select: {
                displayName: true,
                displayImage: true,
                brandProfile: { select: { brandName: true } },
                neupIds: {
                  where: { isPrimary: true },
                  select: { neupId: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
    const profile = member?.individualProfile;
    const account = profile?.account;
    if (!profile || !account) return null;

    const individualName = [profile.firstName, profile.lastName]
      .filter(Boolean)
      .join(" ");
    return {
      name:
        account.displayName ||
        account.brandProfile?.brandName ||
        individualName ||
        "Unnamed Account",
      image: account.displayImage,
      neupid: account.neupIds[0]?.neupId ?? null,
    };
  } catch (error) {
    await logError("database", error, `lookupMemberBasics:${memberId}`);
    return null;
  }
}

/** Resolves a member row ID to its account ID inside one parent account. */
export async function getDirectMemberAccountId(
  parentAccountId: string,
  memberId: string,
): Promise<string | null> {
  const parentGroupId = await getParentGroupId(parentAccountId);
  const member = await prisma.member.findFirst({
    where: { id: memberId, parentAccountId: parentGroupId, status: "active" },
    select: { accountId: true },
  });
  return member?.accountId ?? null;
}

/** Member summary returned by the account team page. */
export type DirectMember = {
  memberId: string | null;
  accountId: string;
  role:
    | "self"
    | "owner"
    | "ownerDependent"
    | "guardian"
    | "administrator"
    | "manager"
    | "member"
    | "assistant"
    | "dependent";
  displayName: string;
  accountPhoto?: string;
  neupId: string | null;
  roleCount: number;
  isPermanent: boolean;
  status: "active" | "invited" | "on_hold" | "expired";
};

/** Returns active team members and pending invitations for one account. */
export async function getDirectMembers(
  accountId: string,
  options: {
    skipPermissionCheck?: boolean;
    workingAccountId?: string;
    groupId?: string;
  } = {},
): Promise<{
  accountName: string;
  accountType: string;
  ownerPhoto: string | null;
  ownerMemberId: string | null;
  teamAccountId: string;
  members: DirectMember[];
}> {
  const activeAccountId = options.skipPermissionCheck
    ? accountId
    : await getActiveAccountId();
  if (activeAccountId !== accountId) {
    return {
      accountName: accountId,
      accountType: "individual",
      ownerPhoto: null,
      ownerMemberId: null,
      teamAccountId: accountId,
      members: [],
    };
  }

  try {
    const workingAsset = options.workingAccountId
      ? await prisma.asset.findFirst({
          where: { childAccountId: options.workingAccountId, status: "active" },
          orderBy: [{ addedOn: "asc" }, { id: "asc" }],
          select: { parentAccountId: true },
        })
      : null;
    const parentGroupId =
      options.groupId ??
      workingAsset?.parentAccountId ??
      (await getParentGroupId(accountId));
    const parentGroup = await prisma.group.findUnique({
      where: { id: parentGroupId },
      select: { accountId: true },
    });
    const ownerMembership = parentGroup?.accountId
      ? null
      : await prisma.member.findFirst({
          where: {
            parentAccountId: parentGroupId,
            role: {
              in: ["self", "owner", "ownerDependent", "guardian", "dependent"],
            },
          },
          orderBy: [{ addedOn: "asc" }, { id: "asc" }],
          select: { accountId: true },
        });
    const teamAccountId =
      parentGroup?.accountId ?? ownerMembership?.accountId ?? accountId;
    const [accountProfile, targetAccount, memberships, invitations] =
      await Promise.all([
        getUserProfile(teamAccountId),
        prisma.account.findUnique({
          where: { id: teamAccountId },
          select: { accountType: true },
        }),
        prisma.member.findMany({
          where: { parentAccountId: parentGroupId, status: "active" },
          select: {
            id: true,
            accountId: true,
            role: true,
            accountSpecificAccessRows: {
              where: { parentId: parentGroupId },
              select: { id: true },
            },
            applicationAccessRows: { select: { id: true } },
          },
        }),
        prisma.request.findMany({
          where: {
            action: "access_invitation",
            senderId: teamAccountId,
            status: "pending",
          },
          select: { recipientId: true, data: true },
        }),
      ]);

    const accountName =
      accountProfile?.nameDisplay ||
      `${accountProfile?.nameFirst ?? ""} ${accountProfile?.nameLast ?? ""}`.trim() ||
      teamAccountId;
    const memberIds = new Set(
      memberships.map((membership) => membership.accountId),
    );
    const ownerMemberId =
      memberships.find((membership) => membership.accountId === teamAccountId)
        ?.id ?? null;
    const confirmedMembers = await Promise.all(
      memberships.map(async (membership): Promise<DirectMember> => {
        const basics = await lookupMemberBasics(membership.id);
        return {
          memberId: membership.id,
          accountId: membership.accountId,
          role: membership.role,
          displayName: basics?.name ?? membership.accountId,
          accountPhoto: basics?.image ?? undefined,
          neupId: basics?.neupid ?? null,
          roleCount:
            membership.accountSpecificAccessRows.length +
            membership.applicationAccessRows.length,
          isPermanent: true,
          status: "active",
        };
      }),
    );
    const invitationsByRecipient = new Map(
      invitations.map((request) => [request.recipientId, request]),
    );
    const invitedIds = Array.from(invitationsByRecipient.keys()).filter(
      (recipientId) => !memberIds.has(recipientId),
    );
    const invitedMembers = await Promise.all(
      invitedIds.map(async (memberId): Promise<DirectMember> => {
        const profile = await getUserProfile(memberId);
        return {
          memberId: null,
          accountId: memberId,
          role: "member",
          displayName:
            profile?.nameDisplay ||
            `${profile?.nameFirst ?? ""} ${profile?.nameLast ?? ""}`.trim() ||
            memberId,
          accountPhoto: profile?.accountPhoto,
          neupId: profile?.neupIdPrimary ?? null,
          roleCount: 0,
          isPermanent: false,
          status: "invited",
        };
      }),
    );

    return {
      accountName,
      accountType: targetAccount?.accountType ?? "individual",
      ownerPhoto: accountProfile?.accountPhoto ?? null,
      ownerMemberId,
      teamAccountId,
      members: [...confirmedMembers, ...invitedMembers],
    };
  } catch (error) {
    await logError("database", error, `getDirectMembers for ${accountId}`);
    return {
      accountName: accountId,
      accountType: "individual",
      ownerPhoto: null,
      ownerMemberId: null,
      teamAccountId: accountId,
      members: [],
    };
  }
}

/** Member details and assigned roles for the account assignment page. */
export type DirectMemberDetail = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
  roles: {
    accessId: string;
    roleId?: string;
    role?:
      | "member"
      | "manager"
      | "administrator"
      | "ownerSelf"
      | "ownerDependent"
      | "guardian";
    roleName: string;
    roleDescription?: string;
    resourceType: "account" | "application" | "connection";
    resourceName: string;
    resourceImage?: string;
    resourceDetail: string;
  }[];
  membershipStatus: "active" | "invited" | "none";
};

type DirectAccessRoleAssetContext = {
  childAccount: {
    displayName: string | null;
    displayImage: string | null;
    brandProfile: { brandName: string | null } | null;
    individualProfile: {
      firstName: string | null;
      lastName: string | null;
    } | null;
  } | null;
  childConnection: {
    account: { displayName: string | null; displayImage: string | null };
    application: { name: string; icon: string | null };
  } | null;
};

/** Resolves a grant's account, application, or connection for its role card. */
function getDirectAccessRoleAssetContext(asset: DirectAccessRoleAssetContext) {
  if (asset.childConnection) {
    const accountName =
      asset.childConnection.account.displayName ?? "Connected account";
    return {
      resourceType: "connection" as const,
      resourceName: asset.childConnection.application.name,
      resourceImage:
        asset.childConnection.application.icon ??
        asset.childConnection.account.displayImage ??
        undefined,
      resourceDetail: `Connection to ${asset.childConnection.application.name} for ${accountName}`,
    };
  }

  const accountName =
    asset.childAccount?.brandProfile?.brandName ||
    asset.childAccount?.displayName ||
    [
      asset.childAccount?.individualProfile?.firstName,
      asset.childAccount?.individualProfile?.lastName,
    ]
      .filter(Boolean)
      .join(" ") ||
    "Account";
  return {
    resourceType: "account" as const,
    resourceName: accountName,
    resourceImage: asset.childAccount?.displayImage ?? undefined,
    resourceDetail: `Account access for ${accountName}`,
  };
}

/** Loads one member's account membership, role grants, and invitation state. */
export async function getDirectMemberDetail(
  accessTo: string,
  memberAccountId: string,
  assetId?: string,
): Promise<DirectMemberDetail | null> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId || activeAccountId !== accessTo) return null;
  const parentGroupId = await getParentGroupId(accessTo);

  try {
    const [
      profile,
      grants,
      accountGrants,
      applicationGrants,
      membership,
      pendingInvitation,
    ] = await Promise.all([
      getUserProfile(memberAccountId),
      prisma.accessConnection.findMany({
        where: {
          asset: { parentAccountId: parentGroupId },
          memberAccountId,
          ...(assetId ? { assetId } : {}),
        },
        select: {
          id: true,
          roleId: true,
          role: { select: { name: true, description: true } },
          asset: {
            select: {
              childAccount: {
                select: {
                  displayName: true,
                  displayImage: true,
                  brandProfile: { select: { brandName: true } },
                  individualProfile: {
                    select: { firstName: true, lastName: true },
                  },
                },
              },
              childConnection: {
                select: {
                  account: {
                    select: { displayName: true, displayImage: true },
                  },
                  application: { select: { name: true, icon: true } },
                },
              },
            },
          },
        },
      }),
      prisma.accessAccount.findMany({
        where: {
          parentId: parentGroupId,
          memberAccountId,
          ...(assetId ? { assetId } : {}),
        },
        select: {
          id: true,
          role: true,
          assetAccount: {
            select: {
              displayName: true,
              displayImage: true,
              brandProfile: { select: { brandName: true } },
              individualProfile: {
                select: { firstName: true, lastName: true },
              },
            },
          },
        },
      }),
      assetId
        ? Promise.resolve([])
        : prisma.accessApplication.findMany({
            where: {
              parentId: parentGroupId,
              member: { individualProfile: { accountId: memberAccountId } },
            },
            select: {
              id: true,
              role: true,
              application: { select: { name: true, icon: true } },
            },
          }),
      prisma.member.findFirst({
        where: {
          parentAccountId: parentGroupId,
          accountId: memberAccountId,
          status: "active",
        },
        select: { id: true },
      }),
      prisma.request.findFirst({
        where: {
          action: "access_invitation",
          senderId: accessTo,
          recipientId: memberAccountId,
          status: "pending",
        },
        select: { id: true },
      }),
    ]);

    if (!profile) return null;
    return {
      accountId: memberAccountId,
      displayName:
        profile.nameDisplay ||
        `${profile.nameFirst ?? ""} ${profile.nameLast ?? ""}`.trim() ||
        memberAccountId,
      accountPhoto: profile.accountPhoto,
      membershipStatus: membership
        ? "active"
        : pendingInvitation
          ? "invited"
          : "none",
      roles: [
        ...grants.map((grant) => ({
          accessId: grant.id,
          roleId: grant.roleId,
          roleName: grant.role?.name ?? grant.roleId,
          roleDescription: grant.role?.description ?? undefined,
          ...getDirectAccessRoleAssetContext(grant.asset),
        })),
        ...accountGrants.map((grant) => {
          const accountName =
            grant.assetAccount.brandProfile?.brandName ||
            grant.assetAccount.displayName ||
            [
              grant.assetAccount.individualProfile?.firstName,
              grant.assetAccount.individualProfile?.lastName,
            ]
              .filter(Boolean)
              .join(" ") ||
            "Account";
          return {
            accessId: grant.id,
            role: grant.role,
            roleName: grant.role,
            resourceType: "account" as const,
            resourceName: accountName,
            resourceImage: grant.assetAccount.displayImage ?? undefined,
            resourceDetail: `Account access for ${accountName}`,
          };
        }),
        ...applicationGrants.map((grant) => ({
          accessId: grant.id,
          roleId: grant.role,
          roleName: grant.role,
          roleDescription: undefined,
          resourceType: "application" as const,
          resourceName: grant.application.name,
          resourceImage: grant.application.icon ?? undefined,
          resourceDetail: `Application access for ${grant.application.name}`,
        })),
      ],
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `getDirectMemberDetail:${accessTo}:${memberAccountId}`,
    );
    return null;
  }
}

/** Returns direct account-asset role IDs keyed by member and child account scope. */
export async function getDirectMemberRoleAssignments(
  parentAccountId: string,
  groupId?: string,
) {
  const parentGroupId = groupId ?? (await getParentGroupId(parentAccountId));
  const grants = await prisma.accessAccount.findMany({
    where: { parentId: parentGroupId },
    select: {
      memberAccountId: true,
      role: true,
      assetAccountId: true,
    },
  });

  return grants.map((grant) => ({
    memberAccountId: grant.memberAccountId,
    assetAccountId: grant.assetAccountId,
    role: grant.role,
  }));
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
export async function getMyDirectRoles(accessTo: string): Promise<{
  ownerName: string;
  myName: string;
  roles: MyDirectRole[];
} | null> {
  try {
    const myAccountId = await getActiveAccountId();
    if (!myAccountId) return null;
    const parentGroupId = await getParentGroupId(accessTo);

    const [ownerProfile, myProfile, grants, accountGrants] = await Promise.all([
      getUserProfile(accessTo),
      getUserProfile(myAccountId),
      prisma.accessConnection.findMany({
        where: {
          asset: { parentAccountId: parentGroupId },
          memberAccountId: myAccountId,
        },
        select: {
          roleId: true,
          role: { select: { name: true, description: true } },
        },
      }),
      prisma.accessAccount.findMany({
        where: { parentId: parentGroupId, memberAccountId: myAccountId },
        select: { role: true },
      }),
    ]);
    if (!ownerProfile) return null;

    const ownerName =
      ownerProfile.nameDisplay ||
      `${ownerProfile.nameFirst ?? ""} ${ownerProfile.nameLast ?? ""}`.trim() ||
      accessTo;
    const myName =
      myProfile?.nameDisplay ||
      `${myProfile?.nameFirst ?? ""} ${myProfile?.nameLast ?? ""}`.trim() ||
      myAccountId;

    return {
      ownerName,
      myName,
      roles: [
        ...grants.map((grant) => ({
          roleId: grant.roleId,
          roleName: grant.role?.name ?? grant.roleId,
          roleDescription: grant.role?.description ?? undefined,
          accessTo,
          ownerName,
        })),
        ...accountGrants.map((grant) => ({
          roleId: grant.role,
          roleName: grant.role,
          accessTo,
          ownerName,
        })),
      ],
    };
  } catch (error) {
    await logError("database", error, `getMyDirectRoles:${accessTo}`);
    return null;
  }
}
