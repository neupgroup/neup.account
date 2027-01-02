"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import prisma from "@neup/core/database/prisma";
import { getActiveAccountId } from "@/services/account/verify";
import { getUserProfile, checkPermissions } from "@/services/user";
import { logError } from "@/services/error-logger";
import {
  cleanupExpiredAccessModel,
  ensureAccessGrant,
} from "@/services/access-model";
import { getGroupIdForAccount } from "@/services/group-lookup";
import {
  ACCESS_APPLICATION_ADD_PERMISSIONS,
  ACCESS_APPLICATION_REMOVE_PERMISSIONS,
} from "@/inapp/permissions/access-view-permissions";

export type ResolvedAccount = {
  accountId: string;
  displayName: string;
  teamMembershipStatus: "active" | "invited" | "none";
};

async function getDirectTeamMembershipStatus(
  ownerAccountId: string,
  memberAccountId: string,
): Promise<"active" | "invited" | "none"> {
  const ownerGroupId = await getGroupIdForAccount(ownerAccountId);
  if (!ownerGroupId) return "none";

  const [membership, pendingInvitation] = await Promise.all([
    prisma.member.findFirst({
      where: {
        accountId: memberAccountId,
        parentAccountId: ownerGroupId,
        status: "active",
      },
      select: { id: true },
    }),
    prisma.request.findFirst({
      where: {
        action: "access_invitation",
        senderId: ownerAccountId,
        recipientId: memberAccountId,
        status: "pending",
      },
      select: { data: true },
    }),
  ]);

  if (membership) return "active";
  if (pendingInvitation) return "invited";

  return "none";
}

// ── Resolve NeupID ────────────────────────────────────────────────────────────

export async function resolveNeupIdForApp(
  appId: string,
  neupId: string,
  selectedAccountId?: string | null,
): Promise<
  | { success: true; account: ResolvedAccount }
  | { success: false; error: string }
> {
  const currentAccountId = await getActiveAccountId(selectedAccountId);
  if (!currentAccountId) {
    return { success: false, error: "Not authenticated." };
  }

  if (!appId.trim()) {
    return { success: false, error: "Application is required." };
  }

  const normalized = neupId.trim().toLowerCase();
  if (!normalized || normalized.length < 3) {
    return { success: false, error: "NeupID must be at least 3 characters." };
  }

  try {
    const [app, record] = await Promise.all([
      prisma.application.findUnique({
        where: { id: appId },
        select: { id: true, name: true, groupId: true },
      }),
      prisma.neupId.findUnique({
        where: { id: normalized },
        select: { accountId: true },
      }),
    ]);

    if (!app) return { success: false, error: "Application not found." };

    if (!record)
      return { success: false, error: "No account found with that NeupID." };
    if (record.accountId === currentAccountId) {
      return { success: false, error: "You cannot assign access to yourself." };
    }

    const [profile, connection, teamMembershipStatus] = await Promise.all([
      getUserProfile(record.accountId),
      prisma.connection.findUnique({
        where: {
          accountId_appId: {
            accountId: record.accountId,
            appId,
          },
        },
        select: {
          id: true,
          status: true,
        },
      }),
      getDirectTeamMembershipStatus(currentAccountId, record.accountId),
    ]);
    const displayName =
      profile?.nameDisplay ||
      (profile?.nameFirst || profile?.nameLast
        ? `${profile.nameFirst ?? ""} ${profile.nameLast ?? ""}`.trim()
        : null) ||
      normalized;

    if (!connection) {
      return {
        success: false,
        error: `${displayName} has not connected ${app.name} yet.`,
      };
    }

    if (connection.status !== "active") {
      return {
        success: false,
        error: `${displayName} cannot be assigned access until their ${app.name} connection is active.`,
      };
    }

    return {
      success: true,
      account: {
        accountId: record.accountId,
        displayName,
        teamMembershipStatus,
      },
    };
  } catch (error) {
    await logError("database", error, `resolveNeupIdForApp:${neupId}`);
    return { success: false, error: "Lookup failed. Please try again." };
  }
}

// ── Assign app access to another account ─────────────────────────────────────

const assignSchema = z.object({
  appId: z.string().min(1),
  connectionId: z.string().min(1).optional(),
  memberId: z.string().min(1),
  roleIds: z
    .array(
      z.enum([
        "administrator",
        "manager",
        "developerAdministrator",
        "developerManager",
        "developer",
        "analyst",
        "reporter",
        "userAdministrator",
        "userManager",
        "userReporter",
        "planAdministrator",
        "planManager",
        "planReporter",
        "financeAdministrator",
        "financeManager",
        "financeReporter",
        "viewer",
      ]),
    )
    .min(1, "Select at least one role."),
});

export async function assignAppAccessToAccount(input: {
  appId: string;
  connectionId?: string;
  memberId: string;
  roleIds: string[];
  selectedAccountId?: string | null;
}): Promise<{
  success: boolean;
  invited?: boolean;
  appName?: string;
  error?: string;
}> {
  const canAdd = await checkPermissions([
    ...ACCESS_APPLICATION_ADD_PERMISSIONS,
  ]);
  if (!canAdd) return { success: false, error: "Permission denied." };

  const accessTo = await getActiveAccountId(input.selectedAccountId);
  if (!accessTo) return { success: false, error: "Not authenticated." };

  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().formErrors[0] ?? "Invalid input.",
    };
  }

  const { appId, memberId, roleIds } = parsed.data;
  if (memberId === accessTo) {
    return { success: false, error: "You cannot assign access to yourself." };
  }

  try {
    const [app, existingConnection, teamMembershipStatus] = await Promise.all([
      prisma.application.findUnique({
        where: { id: appId },
        select: { id: true, name: true, groupId: true },
      }),
      prisma.connection.findUnique({
        where: { accountId_appId: { accountId: memberId, appId } },
        select: { id: true, status: true },
      }),
      getDirectTeamMembershipStatus(accessTo, memberId),
    ]);
    if (!app) return { success: false, error: "Application not found." };
    if ((await getGroupIdForAccount(accessTo)) !== app.groupId) {
      return {
        success: false,
        error: "Application is not owned by the active account.",
      };
    }
    if (!existingConnection) {
      return {
        success: false,
        error: "This account has not connected this application yet.",
      };
    }
    if (existingConnection.status !== "active") {
      return {
        success: false,
        error:
          "This account must have an active application connection before access can be assigned.",
      };
    }
    if (teamMembershipStatus !== "active") {
      return {
        success: false,
        error:
          "Add this person to your team first before assigning application permissions.",
      };
    }
    await prisma.$transaction(async (tx) => {
      await cleanupExpiredAccessModel(tx);

      await tx.accessApplication.deleteMany({
        where: {
          member: { individualProfile: { accountId: memberId } },
          applicationId: appId,
        },
      });

      for (const roleId of roleIds) {
        await ensureAccessGrant(tx, {
          memberAccountId: memberId,
          parentAccountId: accessTo,
          childApplicationId: appId,
          accessApplicationId: appId,
          roleId,
          applicationRole:
            roleId as import("@neup/core/database/prisma").AccessApplicationRole,
        });
      }
    });

    revalidatePath("/access/assetConnections");
    revalidatePath(`/application/${appId}/access`);
    if (input.connectionId) {
      revalidatePath(`/access/assetConnections/${input.connectionId}`);
    }
    revalidatePath("/access/assetConnections");
    return {
      success: true,
      invited: false,
      appName: app.name,
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `assignAppAccessToAccount:${appId}:${memberId}`,
    );
    return { success: false, error: "Failed to assign access." };
  }
}

// ── Revoke app access from an account ────────────────────────────────────────

export async function revokeAppAccessFromAccount(input: {
  appId: string;
  memberId: string;
}): Promise<{ success: boolean; error?: string }> {
  const canRemove = await checkPermissions([
    ...ACCESS_APPLICATION_REMOVE_PERMISSIONS,
  ]);
  if (!canRemove) return { success: false, error: "Permission denied." };

  const accessTo = await getActiveAccountId();
  if (!accessTo) return { success: false, error: "Not authenticated." };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.accessApplication.deleteMany({
        where: {
          member: { accountId: input.memberId },
          applicationId: input.appId,
        },
      });
    });

    revalidatePath("/access/assetConnections");
    revalidatePath(`/application/${input.appId}/access`);
    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `revokeAppAccessFromAccount:${input.appId}:${input.memberId}`,
    );
    return { success: false, error: "Failed to revoke access." };
  }
}
