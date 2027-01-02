"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import prisma from "@neup/core/database/prisma";
import { getPersonalAccountId } from "@/services/account/verify";
import { logError } from "@/services/error-logger";
import { dispatchAccountUpdatedEvent } from "@/services/applications/account-update-events";
import { logActivity } from "@/services/activity/log";
import { activityAction } from "@/services/activity/format";
import {
  cleanupExpiredAccessModel,
  ensureAccessGrant,
} from "@/services/access-model";
import { normalizeApplicationId } from "@/services/applications/identifiers";
import {
  expectedRoleScopesForAccount,
  getRoleAccessFlags,
  roleRequestTarget,
} from "@/services/role-scopes";
import {
  deriveLegacyRoleScopesFromPolicy,
  normalizeAuthzScopeFor,
  normalizeSingleAuthzScopeLevel,
  roleMatchesAssignmentModesPolicy,
} from "@/services/applications/authz-scope-policy";
import { revalidateApplicationRequestsRoutes } from "@/services/applications/revalidate-routes";

async function findRoleIdsForScopes(
  tx: any,
  appId: string,
  scopes: string[],
): Promise<string[]> {
  const roles = await tx.role.findMany({
    where: { appId },
    select: { id: true, scopeFor: true, scopeLevel: true },
  });

  return roles
    .filter((role: { scopeFor: unknown; scopeLevel: unknown }) => {
      const roleScopes = deriveLegacyRoleScopesFromPolicy(
        normalizeAuthzScopeFor(role.scopeFor),
        normalizeSingleAuthzScopeLevel(role.scopeLevel),
      );
      return roleScopes.some((scope) => scopes.includes(scope));
    })
    .map((role: { id: string }) => role.id);
}

const manageApplicationSchema = z.object({
  appId: z.string().min(1, "Application ID is required."),
  permissions: z.array(z.string().min(1)).default([]),
});

export type UserApplicationAccess = {
  id: string;
  name: string;
  description: string;
  website?: string;
  connectionType: "internal" | "external" | "both";
  permissions: string[];
  connectedOn: Date;
};

const INTERNAL_APP_PREFIX = "neup.";
function isInternalApp(appId: string) {
  return appId.startsWith(INTERNAL_APP_PREFIX);
}

export type AssignOwnApplicationRoleResult =
  | {
      success: true;
      mode: "assigned";
      appId: string;
      roleId: string;
      roleName: string;
      scope: string[];
    }
  | {
      success: true;
      mode: "requested";
      appId: string;
      roleId: string;
      roleName: string;
      scope: string[];
      requestId: string;
    }
  | { success: false; error: string };

export async function assignOwnApplicationRole(input: {
  accountId: string;
  appId: string;
  roleReference: string;
  requestSource?: string;
}): Promise<AssignOwnApplicationRoleResult> {
  const accountId = input.accountId?.trim();
  const appId = normalizeApplicationId(input.appId);
  const roleReference = input.roleReference?.trim();

  if (!accountId || !appId || !roleReference) {
    return {
      success: false,
      error: "Account ID, application ID, and role are required.",
    };
  }

  try {
    const [account, application, role] = await Promise.all([
      prisma.account.findUnique({
        where: { id: accountId },
        select: { accountType: true },
      }),
      prisma.application.findUnique({
        where: { id: appId },
        select: { id: true, name: true },
      }),
      prisma.role.findFirst({
        where: {
          appId,
          OR: [{ id: roleReference }, { name: roleReference }],
        },
        select: {
          id: true,
          name: true,
          scopeFor: true,
          scopeLevel: true,
          acquisitionType: true,
          approvalPolicy: true,
        },
      }),
    ]);

    if (!account) return { success: false, error: "Account not found." };
    if (!application)
      return { success: false, error: "Application not found." };
    if (!role)
      return { success: false, error: "Role not found for this application." };

    const accessFlags = getRoleAccessFlags(
      role.acquisitionType,
      role.approvalPolicy,
    );
    const canUsePublicScope = roleMatchesAssignmentModesPolicy({
      accountType: account.accountType,
      scopeFor: role.scopeFor,
      scopeLevel: role.scopeLevel,
      modes: ["public"],
    });
    const canAssignImmediately =
      accessFlags.publiclyEnrollable && canUsePublicScope;
    const requestTarget = canUsePublicScope
      ? roleRequestTarget(role.acquisitionType, role.approvalPolicy)
      : null;
    const requiresApproval = requestTarget !== null;

    if (!canAssignImmediately && !requiresApproval) {
      return {
        success: false,
        error: "This role scope cannot be requested by this account type.",
      };
    }

    const connectionDetails = await prisma.$transaction(async (tx) => {
      await cleanupExpiredAccessModel(tx);

      const existingConnection = await tx.connection.findUnique({
        where: { accountId_appId: { accountId, appId } },
        select: { id: true },
      });
      const connection = existingConnection
        ? existingConnection
        : await tx.connection.create({
            data: { accountId, appId, status: "active" },
            select: { id: true },
          });

      if (canAssignImmediately) {
        const publicScopes = expectedRoleScopesForAccount(
          account.accountType,
          "public",
        );
        if (publicScopes.length > 0) {
          const publicRoleIds = await findRoleIdsForScopes(
            tx,
            appId,
            publicScopes,
          );
          await tx.accessApplication.deleteMany({
            where: {
              applicationId: appId,
              member: { individualProfile: { accountId } },
              role: { not: "administrator" },
            },
          });
        }

        await ensureAccessGrant(tx, {
          memberAccountId: accountId,
          parentAccountId: accountId,
          childApplicationId: appId,
          accessApplicationId: appId,
          roleId: role.id,
          applicationRole: "viewer",
        });

        return {
          connectionId: connection.id,
          requestId: null as string | null,
        };
      }

      const ownerGrant =
        requestTarget === "owner"
          ? await tx.accessApplication.findFirst({
              where: {
                applicationId: appId,
                role: "administrator",
              },
              select: {
                member: {
                  select: {
                    individualProfile: { select: { accountId: true } },
                  },
                },
              },
            })
          : null;

      const request = await tx.request.create({
        data: {
          senderId: accountId,
          recipientId:
            requestTarget === "owner"
              ? (ownerGrant?.member.individualProfile.accountId ?? accountId)
              : accountId,
          action: "applicationRoleRequest",
          type: "applicationRoleRequest",
          data: {
            appId,
            appName: application.name,
            accountId,
            connectionId: connection.id,
            roleIds: [role.id],
            roles: [
              {
                id: role.id,
                name: role.name,
                scopeFor: normalizeAuthzScopeFor(role.scopeFor),
                scopeLevel: normalizeSingleAuthzScopeLevel(role.scopeLevel),
              },
            ],
            assignmentKind: "publicApplicationAccess",
            requestTarget,
            requestSource: input.requestSource ?? "assignOwnApplicationRole",
          },
        },
        select: { id: true },
      });

      return { connectionId: connection.id, requestId: request.id };
    });

    revalidatePath("/connections");
    revalidatePath(`/connections/${appId}`);
    revalidateApplicationRequestsRoutes(appId);

    if (canAssignImmediately) {
      await dispatchAccountUpdatedEvent({ accountId, changedFields: ["role"] });
      return {
        success: true,
        mode: "assigned",
        appId,
        roleId: role.id,
        roleName: role.name,
        scope: deriveLegacyRoleScopesFromPolicy(
          normalizeAuthzScopeFor(role.scopeFor),
          normalizeSingleAuthzScopeLevel(role.scopeLevel),
        ),
      };
    }

    return {
      success: true,
      mode: "requested",
      appId,
      roleId: role.id,
      roleName: role.name,
      scope: deriveLegacyRoleScopesFromPolicy(
        normalizeAuthzScopeFor(role.scopeFor),
        normalizeSingleAuthzScopeLevel(role.scopeLevel),
      ),
      requestId: connectionDetails.requestId!,
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `assignOwnApplicationRole:${accountId}:${appId}:${roleReference}`,
    );
    return { success: false, error: "Failed to assign application role." };
  }
}

export async function getUserApplicationAccess(
  appId: string,
): Promise<UserApplicationAccess | null> {
  const accountId = await getPersonalAccountId();
  if (!accountId) {
    return null;
  }

  try {
    const [application, connection, roleRows] = await Promise.all([
      prisma.application.findUnique({ where: { id: appId } }),
      prisma.connection.findUnique({
        where: {
          accountId_appId: { accountId, appId },
        },
        select: { connectedAt: true },
      }),
      prisma.accessApplication.findMany({
        where: {
          member: { individualProfile: { accountId } },
          applicationId: appId,
        },
        select: { role: true },
      }),
    ]);

    if (!application || !connection) {
      return null;
    }

    const connectionType: UserApplicationAccess["connectionType"] =
      isInternalApp(appId) ? "internal" : "external";
    const permissions = Array.from(new Set(roleRows.map((r) => r.role)));
    const connectedOn = connection.connectedAt;

    return {
      id: application.id,
      name: application.name,
      description: application.description || "",
      website: application.website || undefined,
      connectionType,
      permissions,
      connectedOn,
    };
  } catch (error) {
    await logError("database", error, `getUserApplicationAccess:${appId}`);
    return null;
  }
}

export async function addUserApplicationAccess(input: {
  appId: string;
  permissions: string[];
}) {
  const parsed = manageApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid application input." };
  }

  const accountId = await getPersonalAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const { appId, permissions } = parsed.data;

  try {
    const application = await prisma.application.findUnique({
      where: { id: appId },
      select: { id: true },
    });
    if (!application)
      return { success: false, error: "Application not found." };

    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { accountType: true },
    });
    if (!account) return { success: false, error: "Account not found." };

    const selectedRoles = permissions.length
      ? await prisma.role.findMany({
          where: { id: { in: permissions }, appId },
          select: {
            id: true,
            name: true,
            scopeFor: true,
            scopeLevel: true,
            acquisitionType: true,
            approvalPolicy: true,
          },
        })
      : [];
    if (selectedRoles.length !== permissions.length) {
      return {
        success: false,
        error: "One or more roles were not found for this application.",
      };
    }

    const requestableRoles = selectedRoles.filter(
      (role) =>
        roleMatchesAssignmentModesPolicy({
          accountType: account.accountType,
          scopeFor: role.scopeFor,
          scopeLevel: role.scopeLevel,
          modes: ["public"],
        }) &&
        (() => {
          const flags = getRoleAccessFlags(
            role.acquisitionType,
            role.approvalPolicy,
          );
          return (
            flags.publiclyEnrollable ||
            flags.publiclyRequestable ||
            flags.requestableToOwner
          );
        })(),
    );
    const immediateRoles = requestableRoles.filter(
      (role) =>
        getRoleAccessFlags(role.acquisitionType, role.approvalPolicy)
          .publiclyEnrollable,
    );
    const approvalRoles = requestableRoles.filter(
      (role) =>
        roleRequestTarget(role.acquisitionType, role.approvalPolicy) !== null,
    );
    if (requestableRoles.length !== selectedRoles.length) {
      return {
        success: false,
        error: "One or more roles cannot be requested by this account type.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await cleanupExpiredAccessModel(tx);

      const existingConnection = await tx.connection.findUnique({
        where: { accountId_appId: { accountId, appId } },
        select: { id: true },
      });

      const connection = existingConnection
        ? existingConnection
        : await tx.connection.create({
            data: { accountId, appId, status: "active" },
          });

      if (!existingConnection) {
        await logActivity(
          accountId,
          activityAction.accountConnectionCreate(connection.id, appId),
          "Success",
        );
      }

      const publicScopes = expectedRoleScopesForAccount(
        account.accountType,
        "public",
      );
      if (publicScopes.length > 0) {
        const publicRoleIds = await findRoleIdsForScopes(
          tx,
          appId,
          publicScopes,
        );
        await tx.accessApplication.deleteMany({
          where: {
            applicationId: appId,
            member: { individualProfile: { accountId } },
            role: { not: "administrator" },
          },
        });
      }

      if (immediateRoles.length > 0) {
        for (const role of immediateRoles) {
          await ensureAccessGrant(tx, {
            memberAccountId: accountId,
            parentAccountId: accountId,
            childApplicationId: appId,
            accessApplicationId: appId,
            roleId: role.id,
            applicationRole: "viewer",
          });
        }
      }

      if (approvalRoles.length > 0) {
        const ownerRequestedRoles = approvalRoles.filter(
          (role) =>
            roleRequestTarget(role.acquisitionType, role.approvalPolicy) ===
            "owner",
        );
        const adminRequestedRoles = approvalRoles.filter(
          (role) =>
            roleRequestTarget(role.acquisitionType, role.approvalPolicy) ===
            "admin",
        );
        const ownerGrant =
          ownerRequestedRoles.length > 0
            ? await tx.accessApplication.findFirst({
                where: {
                  applicationId: appId,
                  role: "administrator",
                },
                select: {
                  member: {
                    select: {
                      individualProfile: { select: { accountId: true } },
                    },
                  },
                },
              })
            : null;

        if (ownerRequestedRoles.length > 0) {
          await tx.request.create({
            data: {
              senderId: accountId,
              recipientId:
                ownerGrant?.member.individualProfile.accountId ?? accountId,
              action: "applicationRoleRequest",
              type: "applicationRoleRequest",
              data: {
                appId,
                accountId,
                connectionId: connection.id,
                roleIds: ownerRequestedRoles.map((role) => role.id),
                roles: ownerRequestedRoles.map((role) => ({
                  id: role.id,
                  name: role.name,
                  scopeFor: normalizeAuthzScopeFor(role.scopeFor),
                  scopeLevel: normalizeSingleAuthzScopeLevel(role.scopeLevel),
                })),
                assignmentKind: "publicApplicationAccess",
                requestTarget: "owner",
              },
            },
          });
        }

        if (adminRequestedRoles.length > 0) {
          await tx.request.create({
            data: {
              senderId: accountId,
              recipientId: accountId,
              action: "applicationRoleRequest",
              type: "applicationRoleRequest",
              data: {
                appId,
                accountId,
                connectionId: connection.id,
                roleIds: adminRequestedRoles.map((role) => role.id),
                roles: adminRequestedRoles.map((role) => ({
                  id: role.id,
                  name: role.name,
                  scopeFor: normalizeAuthzScopeFor(role.scopeFor),
                  scopeLevel: normalizeSingleAuthzScopeLevel(role.scopeLevel),
                })),
                assignmentKind: "publicApplicationAccess",
                requestTarget: "admin",
              },
            },
          });
        }
      }
    });

    revalidatePath("/connections");
    revalidatePath(`/connections/${appId}`);
    revalidatePath(`/connections/${appId}/edit`);

    return { success: true, appId };
  } catch (error) {
    await logError("database", error, `addUserApplicationAccess:${appId}`);
    return { success: false, error: "Failed to add application access." };
  }
}

export async function updateUserApplicationPermissions(input: {
  appId: string;
  permissions: string[];
}) {
  const parsed = manageApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid application input." };
  }

  const accountId = await getPersonalAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const { appId, permissions } = parsed.data;

  try {
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { accountType: true },
    });
    if (!account) return { success: false, error: "Account not found." };

    const selectedRoles = permissions.length
      ? await prisma.role.findMany({
          where: { id: { in: permissions }, appId },
          select: {
            id: true,
            name: true,
            scopeFor: true,
            scopeLevel: true,
            acquisitionType: true,
            approvalPolicy: true,
          },
        })
      : [];
    if (selectedRoles.length !== permissions.length) {
      return {
        success: false,
        error: "One or more roles were not found for this application.",
      };
    }

    const requestableRoles = selectedRoles.filter(
      (role) =>
        roleMatchesAssignmentModesPolicy({
          accountType: account.accountType,
          scopeFor: role.scopeFor,
          scopeLevel: role.scopeLevel,
          modes: ["public"],
        }) &&
        (() => {
          const flags = getRoleAccessFlags(
            role.acquisitionType,
            role.approvalPolicy,
          );
          return (
            flags.publiclyEnrollable ||
            flags.publiclyRequestable ||
            flags.requestableToOwner
          );
        })(),
    );
    const immediateRoles = requestableRoles.filter(
      (role) =>
        getRoleAccessFlags(role.acquisitionType, role.approvalPolicy)
          .publiclyEnrollable,
    );
    const approvalRoles = requestableRoles.filter(
      (role) =>
        roleRequestTarget(role.acquisitionType, role.approvalPolicy) !== null,
    );
    if (requestableRoles.length !== selectedRoles.length) {
      return {
        success: false,
        error: "One or more roles cannot be requested by this account type.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await cleanupExpiredAccessModel(tx);

      const publicScopes = expectedRoleScopesForAccount(
        account.accountType,
        "public",
      );
      if (publicScopes.length > 0) {
        const publicRoleIds = await findRoleIdsForScopes(
          tx,
          appId,
          publicScopes,
        );
        await tx.accessApplication.deleteMany({
          where: {
            applicationId: appId,
            member: { individualProfile: { accountId } },
            role: { not: "administrator" },
          },
        });
      }

      if (immediateRoles.length > 0) {
        const connection = await tx.connection.findUnique({
          where: { accountId_appId: { accountId, appId } },
          select: { id: true },
        });

        for (const role of immediateRoles) {
          await ensureAccessGrant(tx, {
            memberAccountId: accountId,
            parentAccountId: accountId,
            childApplicationId: appId,
            accessApplicationId: appId,
            roleId: role.id,
            applicationRole: "viewer",
          });
        }
      }

      if (approvalRoles.length > 0) {
        const connection = await tx.connection.findUnique({
          where: { accountId_appId: { accountId, appId } },
          select: { id: true },
        });
        const ownerRequestedRoles = approvalRoles.filter(
          (role) =>
            roleRequestTarget(role.acquisitionType, role.approvalPolicy) ===
            "owner",
        );
        const adminRequestedRoles = approvalRoles.filter(
          (role) =>
            roleRequestTarget(role.acquisitionType, role.approvalPolicy) ===
            "admin",
        );
        const ownerGrant =
          ownerRequestedRoles.length > 0
            ? await tx.accessApplication.findFirst({
                where: {
                  applicationId: appId,
                  role: "administrator",
                },
                select: {
                  member: {
                    select: {
                      individualProfile: { select: { accountId: true } },
                    },
                  },
                },
              })
            : null;

        if (ownerRequestedRoles.length > 0) {
          await tx.request.create({
            data: {
              senderId: accountId,
              recipientId:
                ownerGrant?.member.individualProfile.accountId ?? accountId,
              action: "applicationRoleRequest",
              type: "applicationRoleRequest",
              data: {
                appId,
                accountId,
                connectionId: connection?.id ?? null,
                roleIds: ownerRequestedRoles.map((role) => role.id),
                roles: ownerRequestedRoles.map((role) => ({
                  id: role.id,
                  name: role.name,
                  scopeFor: normalizeAuthzScopeFor(role.scopeFor),
                  scopeLevel: normalizeSingleAuthzScopeLevel(role.scopeLevel),
                })),
                assignmentKind: "publicApplicationAccess",
                requestTarget: "owner",
              },
            },
          });
        }

        if (adminRequestedRoles.length > 0) {
          await tx.request.create({
            data: {
              senderId: accountId,
              recipientId: accountId,
              action: "applicationRoleRequest",
              type: "applicationRoleRequest",
              data: {
                appId,
                accountId,
                connectionId: connection?.id ?? null,
                roleIds: adminRequestedRoles.map((role) => role.id),
                roles: adminRequestedRoles.map((role) => ({
                  id: role.id,
                  name: role.name,
                  scopeFor: normalizeAuthzScopeFor(role.scopeFor),
                  scopeLevel: normalizeSingleAuthzScopeLevel(role.scopeLevel),
                })),
                assignmentKind: "publicApplicationAccess",
                requestTarget: "admin",
              },
            },
          });
        }
      }
    });

    revalidatePath("/connections");
    revalidatePath(`/connections/${appId}`);
    revalidatePath(`/connections/${appId}/edit`);

    return { success: true, appId };
  } catch (error) {
    await logError(
      "database",
      error,
      `updateUserApplicationPermissions:${appId}`,
    );
    return { success: false, error: "Failed to update permissions." };
  }
}
