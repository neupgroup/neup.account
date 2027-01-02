import { isIP } from "node:net";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { permission } from "@neup/logica/permission";
import { Prisma } from "@neup/core/database/prisma";
import prisma from "@neup/core/database/prisma";
import { getAccountSelectorContext } from "@/services/account/accountSelector";
import {
  getActiveAccountId,
  getPersonalAccountId,
} from "@/services/account/verify";
import { ACCESS_APPLICATION_VIEW_PERMISSIONS } from "@/inapp/permissions/access-view-permissions";
import { checkPermissions } from "@/services/user";
import { logError } from "@/services/error-logger";
import { dispatchAccountUpdatedEvent } from "@/services/applications/account-update-events";
import { logActivity } from "@/services/activity/log";
import { activityAction } from "@/services/activity/format";
import {
  cleanupExpiredAccessModel,
  ensureAccessGrant,
} from "@/services/access-model";
import { getGroupIdForAccount } from "@/services/group-lookup";
import {
  APPLICATION_PUBLIC_MANAGED_AND_ROOT_PERMISSION_DEFINITIONS,
  APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS,
  ROOT_APPLICATION_BASICS_EDIT_PERMISSION,
  ROOT_APPLICATION_CONFIG_UPDATE_PERMISSION,
  ROOT_APPLICATION_CONFIG_VIEW_PERMISSION,
  ROOT_APPLICATION_DEVLOGS_CLEAR_PERMISSION,
  ROOT_APPLICATION_DEVLOGS_VIEW_PERMISSION,
  ROOT_APPLICATION_LOGS_VIEW_PERMISSION,
  ROOT_APPLICATION_ROLES_MANAGE_PERMISSION,
  ROOT_APPLICATION_ROLES_RESET_PUSH_PERMISSION,
  ROOT_APPLICATION_ROLES_VIEW_PERMISSION,
  ROOT_APPLICATION_ACCOUNT_DELETE_PERMISSION,
  ROOT_APPLICATION_ACCOUNT_ROLE_UPDATE_PERMISSION,
  ROOT_APPLICATION_ACCOUNT_VIEW_PERMISSION,
  ROOT_APPLICATION_USER_REMOVE_PERMISSION,
  ROOT_APPLICATION_USER_UPDATE_ROLE_PERMISSION,
  ROOT_APPLICATION_USER_VIEW_PERMISSION,
  ROOT_APPLICATION_VIEW_PERMISSION,
  getApplicationPermissionNames,
  type ApplicationPermissionBase,
  type ApplicationPermissionAudience,
} from "@/services/applications/permission-definitions";
import {
  getRoleAccessFlags,
  isRoleDirectlyAssignable,
  roleRequestTarget,
} from "@/services/role-scopes";
import {
  deriveLegacyRoleScopesFromPolicy,
  normalizeAuthzScopeFor,
  normalizeSingleAuthzScopeLevel,
  roleMatchesAssignmentModesPolicy,
} from "@/services/applications/authz-scope-policy";
import {
  revalidateApplicationConfigRoutes,
  revalidateApplicationDetailRoutes,
  revalidateApplicationEditRoutes,
  revalidateApplicationLogsRoutes,
  revalidateApplicationRequestsRoutes,
  revalidateApplicationUsersRoutes,
} from "@/services/applications/revalidate-routes";
import {
  applicationAccessFields,
  applicationResponseFields,
  applicationTokenFields,
  type Application,
  type ApplicationAccessField,
  type ApplicationEndpointConfig,
  type ApplicationPolicyEntry,
  type ManagedApplication,
  type ApplicationDetailsV2,
  applicationPartyValues,
  type ApplicationParty,
} from "@/services/applications/types";
import { isValidApplicationId } from "@/services/applications/identifiers";
import {
  extractApplicationAuthzConfig,
  normalizeApplicationAuthzDefinitions,
  type ApplicationAuthzConfig,
} from "@/services/applications/authz-config";
import {
  extractGenderFromDetails,
  resolveDisplayImage,
} from "@/inapp/display-image";
import {
  APPLICATION_MUTATION_BASES,
  APPLICATION_VIEW_BASES,
  applicationAuthzDefinitionTupleSchema,
  canCurrentAccountAccessApplicationByBase,
  canAccountViewApplicationThroughGroup,
  getApplicationViewGroupIdsForAccount,
  canActorManageGroup,
  createApplicationSchema,
  getApplicationAuthorization,
  getApplicationRoleGrantsForAccount,
  getCurrentScopedApplicationPermissionNames,
  hasAnyRootApplicationPermission,
  hasAnyPermissionName,
  hasRootApplicationPermission,
  normalizeAccess,
  normalizeEndpoints,
  normalizePolicies,
  normalizeText,
  reserveAvailableApplicationId,
  resolveApplicationCreateOwnerAccountId,
  resolveApplicationAccessForAccount,
  responseAccessSet,
  saveAccessSchema,
  saveEndpointsSchema,
  savePoliciesSchema,
  saveSecretSchema,
  tokenFieldSet,
  updateApplicationStatusSchema,
} from "@/services/applications/manage-shared";
import { applicationRolePermissions } from "@/services/applications/access-roles";
import {
  canCurrentAccountClearApplicationDevLogs,
  canCurrentAccountDeleteApplication,
  canCurrentAccountEditApplicationBasics,
  canCurrentAccountManageApplicationRoles,
  canCurrentAccountRemoveApplicationUser,
  canCurrentAccountResetApplicationRolePush,
  canCurrentAccountUpdateApplicationConfig,
  canCurrentAccountUpdateApplicationUserRole,
  canCurrentAccountViewApplication,
  canCurrentAccountViewApplicationConfig,
  canCurrentAccountViewApplicationDevLogs,
  canCurrentAccountViewApplicationLogs,
  canCurrentAccountViewApplicationRoles,
  canCurrentAccountViewApplicationUsers,
} from "@/services/applications/manage-permissions";

export type ApplicationDetailsForViewer = {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  configuredAccess: ApplicationAccessField[];
  accessedData: string[];
  hasUsedApp: boolean;
  policies: ApplicationPolicyEntry[];
  endpoints: ApplicationEndpointConfig;
  canDelete: boolean;
};

/**
 * Function getApplicationDetailsForViewer.
 */
export async function getApplicationDetailsForViewer(
  appId: string,
): Promise<ApplicationDetailsForViewer | null> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId) return null;

  const personalAccountId = await getPersonalAccountId();

  try {
    const [authorization, canViewThroughGroup] = await Promise.all([
      getApplicationAuthorization(activeAccountId, appId),
      canAccountViewApplicationThroughGroup(activeAccountId, appId),
    ]);
    if (
      !authorization.exists ||
      (!authorization.canView && !canViewThroughGroup)
    )
      return null;

    const [application, appSessions, canDelete] = await Promise.all([
      prisma.application.findUnique({
        where: { id: appId },
        select: {
          id: true,
          name: true,
          description: true,
          icon: true,
          responseFields: true,
          policies: true,
          endpoints: true,
        },
      }),
      personalAccountId
        ? getApplicationRoleGrantsForAccount(personalAccountId, appId)
        : [],
      prisma.application
        .findUnique({ where: { id: appId }, select: { groupId: true } })
        .then((application) =>
          application
            ? canActorManageGroup(application.groupId, [
                "self",
                "owner",
                "guardian",
              ])
            : false,
        ),
    ]);

    if (!application) return null;

    const configuredAccess = normalizeAccess(application.responseFields).filter(
      (field) => responseAccessSet.has(field),
    );
    const policies = normalizePolicies(application.policies);
    const endpoints = normalizeEndpoints(application.endpoints);

    const accessedData = Array.from(
      new Set(appSessions.map((row) => row.roleId)),
    );

    return {
      id: application.id,
      name: application.name,
      description: application.description || undefined,
      icon: application.icon || undefined,
      configuredAccess,
      accessedData,
      hasUsedApp: appSessions.length > 0,
      policies,
      endpoints,
      canDelete,
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `getApplicationDetailsForViewer:${appId}`,
    );
    return null;
  }
}

/**
 * Function deleteManagedApplication.
 */
export async function deleteManagedApplication(
  appId: string,
): Promise<{ success: boolean; error?: string }> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId) {
    return { success: false, error: "Not signed in." };
  }

  try {
    const application = await prisma.application.findUnique({
      where: { id: appId },
      select: { groupId: true },
    });
    const canDelete = application
      ? await canActorManageGroup(application.groupId, [
          "self",
          "owner",
          "guardian",
        ])
      : false;
    if (!canDelete) {
      return {
        success: false,
        error: "You do not have permission to delete this application.",
      };
    }

    await prisma.application.delete({
      where: { id: appId },
    });

    const actorAccountId = await getPersonalAccountId();
    await logActivity(
      activeAccountId,
      activityAction.applicationDeleted(appId),
      "Success",
      undefined,
      actorAccountId ?? undefined,
    );

    revalidatePath("/application");
    return { success: true };
  } catch (error) {
    await logError("database", error, `deleteManagedApplication:${appId}`);
    return { success: false, error: "Failed to delete application." };
  }
}

/**
 * Function createManagedApplication.
 */
export async function createManagedApplication(input: {
  name: string;
  appId: string;
  ownerAccountId?: string | null;
}) {
  const parsed = createApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid application details." };
  }

  const normalizedAppId = parsed.data.appId.toLowerCase();
  if (!isValidApplicationId(normalizedAppId)) {
    return { success: false, error: "Invalid application identifier." };
  }

  const createOwner = await resolveApplicationCreateOwnerAccountId(
    input.ownerAccountId,
  );
  if (!createOwner.success) {
    return { success: false, error: createOwner.error };
  }
  const accountId = createOwner.accountId;
  const actorAccountId = createOwner.actorAccountId;

  try {
    const application = await prisma.$transaction(async (tx) => {
      // Ensure the application.owner role and its permissions exist before creating grants.
      // This makes createManagedApplication self-contained regardless of seed state.
      const permissionDefinitions =
        APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS.map(
          (permission, index) => ({
            id: `cap-appowner-${index + 1}-${permission.name
              .replace(/[^a-zA-Z0-9]+/g, "-")
              .replace(/^-+|-+@base/g, "")
              .toLowerCase()}`,
            ...permission,
          }),
        );
      const permissions: Array<{
        id: string;
        name: string;
        description: string | null;
      }> = [];
      for (const cap of permissionDefinitions) {
        const permission = await tx.permission.upsert({
          where: { name_appId: { name: cap.name, appId: "neup.account" } },
          update: {
            name: cap.name,
            description: cap.description,
            appId: "neup.account",
            scopeFor: cap.scopeFor,
            scopeLevel: cap.scopeLevel,
            approvalPolicy: cap.approvalPolicy,
          },
          create: {
            id: cap.id,
            name: cap.name,
            description: cap.description,
            appId: "neup.account",
            scopeFor: cap.scopeFor,
            scopeLevel: cap.scopeLevel,
            approvalPolicy: cap.approvalPolicy,
          },
          select: { id: true, name: true, description: true },
        });
        permissions.push(permission);
      }
      await tx.role.upsert({
        where: { id: "application.owner" },
        update: {
          name: "application.owner",
          description: "Full ownership of an application.",
          appId: "neup.account",
          scopeFor: ["for_individual"],
          scopeLevel: "assignable.byTeam",
        },
        create: {
          id: "application.owner",
          name: "application.owner",
          description: "Full ownership of an application.",
          appId: "neup.account",
          scopeFor: ["for_individual"],
          scopeLevel: "assignable.byTeam",
        },
      });
      await tx.rolePermission.deleteMany({
        where: { roleId: "application.owner" },
      });
      await tx.rolePermission.createMany({
        data: permissions.map((cap) => ({
          roleId: "application.owner",
          permissionId: cap.id,
          scopeFor: "for_individual",
          scopeLevel: "assignable.byTeam",
        })),
        skipDuplicates: true,
      });
      await tx.role.update({
        where: { id: "application.owner" },
        data: {
          permissions: permissions.map((permission) => permission.name),
        },
      });
      const reservedId = await reserveAvailableApplicationId(
        tx,
        normalizedAppId,
      );
      const applicationId = reservedId.appId;
      const applicationGroupId = await getGroupIdForAccount(accountId);
      if (!applicationGroupId)
        throw new Error("Application owner group was not found.");

      const createdApp = await tx.application.create({
        data: {
          id: applicationId,
          developer: accountId,
          groupId: applicationGroupId,
          name: parsed.data.name,
          status: "development",
        },
        select: {
          id: true,
          name: true,
        },
      });

      await ensureAccessGrant(tx, {
        memberAccountId: accountId,
        parentAccountId: accountId,
        childApplicationId: createdApp.id,
        accessApplicationId: createdApp.id,
        roleId: "application.owner",
        applicationRole: "administrator",
        details: {
          permissions: permissions.map((permission) => ({
            id: permission.id,
            name: permission.name,
            description: permission.description ?? null,
          })),
        },
      });

      return { id: createdApp.id };
    });

    await logActivity(
      actorAccountId,
      activityAction.applicationCreated(application.id),
      "Success",
    );

    revalidatePath("/application");
    return { success: true, appId: application.id };
  } catch (error) {
    await logError("database", error, "createManagedApplication");
    return { success: false, error: "Failed to create application." };
  }
}

/**
 * Function getManagedApplications.
 */
export async function getManagedApplications(): Promise<
  Array<{
    id: string;
    name: string;
    slug?: string;
    icon?: string;
    createdAt: Date;
    hasSecretKey: boolean;
    status?: string;
  }>
> {
  const accountId = await getActiveAccountId();
  if (!accountId) {
    return [];
  }

  const permissionNames = await getCurrentScopedApplicationPermissionNames(
    accountId,
    APPLICATION_VIEW_BASES,
  );
  const managedGroupIds = await getApplicationViewGroupIdsForAccount(accountId);

  try {
    const accessRows = await prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        icon: string | null;
        createdAt: Date;
        appSecret: string | null;
        status: string | null;
        role: string;
      }>
    >(Prisma.sql`
      SELECT
        application.id,
        application.name,
        application.icon,
        application.created_at AS "createdAt",
        application.app_secret AS "appSecret",
        application.status,
        access_row.role::text AS "role"
      FROM access_applications AS access_row
      JOIN members AS access_member
        ON access_member.id = access_row.member_id
        AND access_member.parent_id = access_row.parent_id
        AND access_member.status = 'active'
      JOIN application
        ON application.id = access_row.application_id
      WHERE access_member.account_id = ${accountId}
      ORDER BY application.created_at DESC, access_row.id DESC
    `);

    const applicationsById = new Map<
      string,
      {
        id: string;
        name: string;
        icon: string | null;
        createdAt: Date;
        appSecret: string | null;
        status: string | null;
        isOwner: boolean;
        canView: boolean;
      }
    >();

    for (const row of accessRows) {
      const isOwner = row.role === "administrator";
      const canView =
        isOwner ||
        hasAnyPermissionName(
          new Set(
            applicationRolePermissions(
              row.role as import("@neup/core/database/prisma").AccessApplicationRole,
            ),
          ),
          permissionNames,
        );
      if (!canView) continue;

      const existing = applicationsById.get(row.id);
      if (existing) {
        existing.isOwner ||= isOwner;
        existing.canView ||= canView;
        continue;
      }

      applicationsById.set(row.id, { ...row, isOwner, canView });
    }

    const visibleApplications = Array.from(applicationsById.values());
    if (managedGroupIds.length > 0) {
      const groupApplications = await prisma.application.findMany({
        where: { groupId: { in: managedGroupIds } },
        select: {
          id: true,
          name: true,
          icon: true,
          createdAt: true,
          appSecret: true,
          status: true,
        },
      });
      const existingIds = new Set(
        visibleApplications.map((application) => application.id),
      );
      for (const application of groupApplications) {
        if (existingIds.has(application.id)) continue;
        visibleApplications.push({
          ...application,
          isOwner: false,
          canView: true,
        });
      }
    }

    return visibleApplications.map((application) => ({
      id: application.id,
      name: application.name,
      icon: application.icon || undefined,
      createdAt: application.createdAt,
      hasSecretKey: Boolean(application.appSecret),
      status: application.status || undefined,
    }));
  } catch (error) {
    await logError("database", error, "getManagedApplications");
    return [];
  }
}

/**
 * Function getManagedApplication.
 */
export async function getManagedApplication(
  appId: string,
): Promise<ManagedApplication | null> {
  const accountId = await getActiveAccountId();
  if (!accountId) {
    return null;
  }

  try {
    const authorization = await getApplicationAuthorization(accountId, appId);
    if (!authorization.exists || !authorization.canView) {
      return null;
    }

    const [application, authzWebhookRecord] = await Promise.all([
      prisma.application.findFirst({
        where: { id: appId },
        select: {
          id: true,
          name: true,
          createdAt: true,
          appSecret: true,
          responseFields: true,
          details: true,
          policies: true,
          endpoints: true,
        },
      }),
      prisma.applicationBridge.findFirst({
        where: { appId, type: "authzWebhook" },
        select: { value: true },
      }),
    ]);

    if (!application) {
      return null;
    }

    return {
      id: application.id,
      name: application.name,
      createdAt: application.createdAt,
      hasSecretKey: Boolean(application.appSecret),
      access: normalizeAccess(
        application.responseFields.length > 0
          ? application.responseFields
          : ((application as any).details?.access ?? []),
      ).filter((field) => responseAccessSet.has(field)),
      policies: normalizePolicies(application.policies),
      endpoints: normalizeEndpoints(application.endpoints),
      authzWebhookUrl: authzWebhookRecord?.value ?? null,
    };
  } catch (error) {
    await logError("database", error, `getManagedApplication:${appId}`);
    return null;
  }
}

/**
 * Function saveApplicationSecret.
 */
export async function saveApplicationSecret(input: {
  appId: string;
  secretKey: string;
}) {
  const parsed = saveSecretSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid secret key." };
  }

  const accountId = await getActiveAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const canUpdateConfig = await canCurrentAccountUpdateApplicationConfig(
    parsed.data.appId,
  );
  if (!canUpdateConfig) {
    return { success: false, error: "Permission denied." };
  }

  try {
    const authorization = await getApplicationAuthorization(
      accountId,
      parsed.data.appId,
    );
    if (!authorization.exists) {
      return { success: false, error: "Application not found." };
    }

    const result = await prisma.application.updateMany({
      where: {
        id: parsed.data.appId,
      },
      data: {
        appSecret: parsed.data.secretKey,
      },
    });

    if (result.count === 0) {
      return { success: false, error: "Application not found." };
    }

    revalidateApplicationDetailRoutes(parsed.data.appId);

    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `saveApplicationSecret:${parsed.data.appId}`,
    );
    return { success: false, error: "Failed to save secret key." };
  }
}

/**
 * Function saveApplicationAccess.
 */
export async function saveApplicationAccess(input: {
  appId: string;
  access: ApplicationAccessField[];
}) {
  const parsed = saveAccessSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid access list." };
  }

  const accountId = await getActiveAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const canUpdateConfig = await canCurrentAccountUpdateApplicationConfig(
    parsed.data.appId,
  );
  if (!canUpdateConfig) {
    return { success: false, error: "Permission denied." };
  }

  try {
    const authorization = await getApplicationAuthorization(
      accountId,
      parsed.data.appId,
    );
    if (!authorization.exists) {
      return { success: false, error: "Application not found." };
    }

    const sanitizedAccess = parsed.data.access.filter((field) =>
      responseAccessSet.has(field),
    );

    const existing = await prisma.application.findUnique({
      where: { id: parsed.data.appId },
      select: { details: true },
    });

    const existingDetails =
      existing?.details && typeof existing.details === "object"
        ? (existing.details as Record<string, unknown>)
        : {};

    const result = await prisma.application.updateMany({
      where: { id: parsed.data.appId },
      data: {
        responseFields: sanitizedAccess,
        details: { ...existingDetails, access: sanitizedAccess },
      },
    });

    if (result.count === 0) {
      return { success: false, error: "Application not found." };
    }

    revalidateApplicationDetailRoutes(parsed.data.appId);

    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `saveApplicationAccess:${parsed.data.appId}`,
    );
    return { success: false, error: "Failed to save access list." };
  }
}

/**
 * Function saveApplicationPolicies.
 */
export async function saveApplicationPolicies(input: {
  appId: string;
  policies: ApplicationPolicyEntry[];
}) {
  const parsed = savePoliciesSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid policies." };
  }

  const accountId = await getActiveAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const canUpdateConfig = await canCurrentAccountUpdateApplicationConfig(
    parsed.data.appId,
  );
  if (!canUpdateConfig) {
    return { success: false, error: "Permission denied." };
  }

  try {
    const authorization = await getApplicationAuthorization(
      accountId,
      parsed.data.appId,
    );
    if (!authorization.exists) {
      return { success: false, error: "Application not found." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.applicationPolicy.deleteMany({
        where: { appId: parsed.data.appId },
      });
      if (parsed.data.policies.length > 0) {
        await tx.applicationPolicy.createMany({
          data: parsed.data.policies.map((p) => ({
            appId: parsed.data.appId,
            policyType: p.name,
            policyValue: p.policy,
          })),
        });
      }
    });

    revalidateApplicationDetailRoutes(parsed.data.appId);

    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `saveApplicationPolicies:${parsed.data.appId}`,
    );
    return { success: false, error: "Failed to save policies." };
  }
}

/**
 * Function saveApplicationEndpoints.
 */
export async function saveApplicationEndpoints(
  input: { appId: string } & ApplicationEndpointConfig,
) {
  const parsed = saveEndpointsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid endpoint information." };
  }

  const accountId = await getActiveAccountId();
  if (!accountId) {
    return { success: false, error: "Not signed in." };
  }

  const canUpdateConfig = await canCurrentAccountUpdateApplicationConfig(
    parsed.data.appId,
  );
  if (!canUpdateConfig) {
    return { success: false, error: "Permission denied." };
  }

  try {
    const authorization = await getApplicationAuthorization(
      accountId,
      parsed.data.appId,
    );
    if (!authorization.exists) {
      return { success: false, error: "Application not found." };
    }

    const result = await prisma.application.updateMany({
      where: {
        id: parsed.data.appId,
      },
      data: {
        endpoints: {
          dataDeletionApi: normalizeText(parsed.data.dataDeletionApi),
          dataDeletionPage: normalizeText(parsed.data.dataDeletionPage),
          accountBlock: normalizeText(parsed.data.accountBlock),
          accountBlockApi: normalizeText(parsed.data.accountBlockApi),
          logoutPage: normalizeText(parsed.data.logoutPage),
          logoutApi: normalizeText(parsed.data.logoutApi),
        },
      },
    });

    if (result.count === 0) {
      return { success: false, error: "Application not found." };
    }

    revalidateApplicationDetailRoutes(parsed.data.appId);

    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `saveApplicationEndpoints:${parsed.data.appId}`,
    );
    return { success: false, error: "Failed to save endpoint information." };
  }
}

/**
 * Function updateManagedApplicationStatus.
 */
export async function updateManagedApplicationStatus(input: {
  appId: string;
  status: "development" | "active" | "rejected" | "blocked";
}) {
  const parsed = updateApplicationStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid application status." };
  }

  const [isRootAppManager, isBrandManager] = await Promise.all([
    hasRootApplicationPermission(ROOT_APPLICATION_BASICS_EDIT_PERMISSION),
    checkPermissions(["linked_accounts.brand.manager"]),
  ]);
  if (!isRootAppManager && !isBrandManager) {
    notFound();
  }
  if (!isRootAppManager && !isBrandManager) {
    return { success: false, error: "Permission denied." };
  }

  try {
    const result = await prisma.application.updateMany({
      where: {
        id: parsed.data.appId,
      },
      data: {
        status: parsed.data.status,
      },
    });

    if (result.count === 0) {
      return { success: false, error: "Application not found." };
    }

    revalidatePath("/manage/applications");
    revalidateApplicationDetailRoutes(parsed.data.appId);

    return { success: true };
  } catch (error) {
    await logError(
      "database",
      error,
      `updateManagedApplicationStatus:${parsed.data.appId}`,
    );
    return { success: false, error: "Failed to update application status." };
  }
}
