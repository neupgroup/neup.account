import prisma from "@neup/core/database/prisma";
import { getGroupIdForAccount } from "@/services/group-lookup";

/** Resolves the group used by account-scoped asset pages. */
async function resolveParentGroupId(
  accountId: string,
  groupId?: string,
): Promise<string> {
  return groupId || (await getGroupIdForAccount(accountId)) || accountId;
}

/** Lists account assets owned directly by an account. */
export async function getDirectAccountAssets(
  accountId: string,
  options: { memberAccountId?: string; groupId?: string } = {},
) {
  const parentGroupId = await resolveParentGroupId(accountId, options.groupId);
  return prisma.asset.findMany({
    where: {
      parentAccountId: parentGroupId,
      childAccountId: { not: null },
      ...(options.memberAccountId
        ? {
            accountSpecificAccessRows: {
              some: { memberAccountId: options.memberAccountId },
            },
          }
        : {}),
    },
    orderBy: [{ addedOn: "desc" }, { id: "asc" }],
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
          individualProfile: {
            select: { firstName: true, lastName: true, details: true },
          },
        },
      },
    },
  });
}

/** Reads one account asset attached directly to an account. */
export async function getDirectAccountAsset(
  accountId: string,
  assetId: string,
) {
  const parentGroupId = await resolveParentGroupId(accountId);
  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      parentAccountId: parentGroupId,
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
          individualProfile: {
            select: { firstName: true, lastName: true, details: true },
          },
        },
      },
      accountSpecificAccessRows: {
        where: { parentId: parentGroupId, member: { status: "active" } },
        orderBy: [{ assignedOn: "asc" }, { id: "asc" }],
        select: {
          id: true,
          memberId: true,
          role: true,
          memberAccount: {
            select: {
              account: {
                select: { id: true, displayName: true, accountType: true },
              },
            },
          },
        },
      },
    },
  });
  if (!asset) return null;
  return {
    ...asset,
    accessRows: asset.accountSpecificAccessRows.map((grant) => ({
      id: grant.id,
      memberId: grant.memberId,
      role: { name: grant.role },
      memberAccount: grant.memberAccount.account,
    })),
  };
}

/** Reads an account asset by its child account ID and includes its active grants. */
export async function getDirectAccountAssetByChildAccount(
  accountId: string,
  childAccountId: string,
) {
  const parentGroupId = await resolveParentGroupId(accountId);
  const asset = await prisma.asset.findFirst({
    where: {
      parentAccountId: parentGroupId,
      childAccountId,
    },
    orderBy: [{ addedOn: "desc" }, { id: "asc" }],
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
          individualProfile: {
            select: { firstName: true, lastName: true, details: true },
          },
        },
      },
      accountSpecificAccessRows: {
        where: { parentId: parentGroupId, member: { status: "active" } },
        orderBy: [{ assignedOn: "asc" }, { id: "asc" }],
        select: {
          id: true,
          memberId: true,
          role: true,
          memberAccount: {
            select: {
              account: {
                select: { id: true, displayName: true, accountType: true },
              },
            },
          },
        },
      },
    },
  });
  if (!asset) return null;
  return {
    ...asset,
    accessRows: asset.accountSpecificAccessRows.map((grant) => ({
      id: grant.id,
      memberId: grant.memberId,
      role: { name: grant.role },
      memberAccount: grant.memberAccount.account,
    })),
  };
}

/** Lists application assets attached directly to an account. */
export async function getDirectAccountApplications(
  accountId: string,
  options: { memberAccountId?: string; groupId?: string } = {},
) {
  const parentGroupId = await resolveParentGroupId(accountId, options.groupId);
  const applications = await prisma.application.findMany({
    where: {
      groupId: parentGroupId,
      ...(options.memberAccountId
        ? {
            accessAssignments: {
              some: {
                parentId: parentGroupId,
                member: { accountId: options.memberAccountId },
              },
            },
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: {
      group: false,
      accessAssignments: {
        where: { parentId: parentGroupId },
        select: {
          id: true,
          role: true,
          member: {
            select: {
              individualProfile: {
                select: {
                  account: { select: { id: true, displayName: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  return applications.map((application) => ({
    id: application.id,
    status: "active",
    addedOn: application.createdAt,
    childApplication: application,
    accessRows: application.accessAssignments.map((assignment) => ({
      id: assignment.id,
      roleId: assignment.role,
      role: { name: assignment.role },
      memberAccount: assignment.member.individualProfile.account,
    })),
  }));
}

/** Lists connection assets attached directly to an account's group. */
export async function getDirectAccountConnections(
  accountId: string,
  options: { groupId?: string } = {},
) {
  const parentGroupId = await resolveParentGroupId(accountId, options.groupId);
  return prisma.asset.findMany({
    where: { parentAccountId: parentGroupId, childConnectionId: { not: null } },
    orderBy: [{ addedOn: "desc" }, { id: "asc" }],
    select: {
      id: true,
      status: true,
      addedOn: true,
      childConnection: {
        select: {
          id: true,
          accountId: true,
          appId: true,
          status: true,
          connectedAt: true,
          application: { select: { name: true, icon: true } },
        },
      },
    },
  });
}

/** Reads one application asset attached directly to an account and its active grants. */
export async function getDirectAccountApplication(
  accountId: string,
  assetId: string,
) {
  const parentGroupId = await resolveParentGroupId(accountId);
  const application = await prisma.application.findFirst({
    where: {
      id: assetId,
      groupId: parentGroupId,
    },
    select: {
      id: true,
      groupId: true,
      status: true,
      name: true,
      description: true,
      icon: true,
      createdAt: true,
      accessAssignments: {
        where: { parentId: parentGroupId },
        select: {
          id: true,
          memberId: true,
          role: true,
          member: {
            select: {
              individualProfile: {
                select: {
                  account: {
                    select: { id: true, displayName: true, accountType: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!application) return null;
  return {
    id: application.id,
    status: "active",
    addedOn: application.createdAt,
    childApplication: application,
    accessRows: application.accessAssignments.map((assignment) => ({
      id: assignment.id,
      memberId: assignment.memberId,
      roleId: assignment.role,
      role: { name: assignment.role },
      memberAccount: assignment.member.individualProfile.account,
    })),
  };
}

/** Loads active members from the exact group that owns an application. */
export async function getApplicationGroupMembers(applicationId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { groupId: true },
  });
  if (!application) return [];

  const members = await prisma.member.findMany({
    where: { parentAccountId: application.groupId, status: "active" },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: {
      accountId: true,
      role: true,
      individualProfile: {
        select: {
          firstName: true,
          lastName: true,
          account: { select: { displayName: true, displayImage: true } },
        },
      },
    },
  });

  return members.map((member) => ({
    accountId: member.accountId,
    role: member.role,
    displayName:
      member.individualProfile.account.displayName ||
      [member.individualProfile.firstName, member.individualProfile.lastName]
        .filter(Boolean)
        .join(" ") ||
      member.accountId,
    accountPhoto: member.individualProfile.account.displayImage ?? undefined,
  }));
}
