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
  activeAccessWhere,
  cleanupExpiredAccessModel,
  ensureAccessGrant,
} from "@/services/access-model";
import {
  APPLICATION_PUBLIC_MANAGED_AND_ROOT_PERMISSION_DEFINITIONS,
  APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS,
  APPLICATION_USER_ROLE_ASSIGN_PUBLIC_REQUESTABLE_ROLES_PERMISSION,
  APPLICATION_USER_ROLE_ASSIGN_PUBLIC_ROLES_PERMISSION,
  APPLICATION_USER_ROLE_ASSIGN_ROOT_ROLES_PERMISSION,
  ROOT_APPLICATION_BASICS_EDIT_PERMISSION,
  ROOT_APPLICATION_CONFIG_UPDATE_PERMISSION,
  ROOT_APPLICATION_CONFIG_VIEW_PERMISSION,
  ROOT_APPLICATION_DELETE_PERMISSION,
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
import {
  buildApplicationId,
  camelCaseApplicationIdSegment,
  generateApplicationIdSuffix,
  isValidApplicationIdPrefix,
  isValidApplicationIdSegment,
  normalizeApplicationIdSegment,
  normalizeApplicationIdPrefix,
} from "@/services/applications/identifiers";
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
  canActorManageGroup,
  applicationAuthzDefinitionTupleSchema,
  canCurrentAccountAccessApplicationByBase,
  getApplicationAuthorization,
  getApplicationRoleGrantsForAccount,
  getCurrentScopedApplicationPermissionNames,
  hasAnyRootApplicationPermission,
  hasAnyPermissionName,
  hasApplicationPermission,
  hasRootApplicationPermission,
  normalizeAccess,
  normalizeEndpoints,
  normalizePolicies,
  normalizeText,
  ownerRoleKeys,
  reserveAvailableApplicationId,
  resolveApplicationAccessForAccount,
  responseAccessSet,
  tokenFieldSet,
} from "@/services/applications/manage-shared";

export async function canCurrentAccountManageApplicationRoles(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["roles.manage"]);
}

export async function canCurrentAccountEditApplicationBasics(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["basics.edit"]);
}

export async function canCurrentAccountDeleteApplication(
  appId: string,
): Promise<boolean> {
  const application = await prisma.application.findUnique({
    where: { id: appId },
    select: { groupId: true },
  });
  return application
    ? canActorManageGroup(application.groupId, ["self", "owner", "guardian"])
    : false;
}

export async function canCurrentAccountViewApplicationConfig(
  appId: string,
): Promise<boolean> {
  if (await canCurrentAccountUpdateApplicationConfig(appId)) return true;
  return canCurrentAccountAccessApplicationByBase(appId, ["config.view"]);
}

export async function canCurrentAccountUpdateApplicationConfig(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["config.update"]);
}

export async function canCurrentAccountViewApplicationRoles(
  appId: string,
): Promise<boolean> {
  if (await canCurrentAccountManageApplicationRoles(appId)) return true;
  if (await canCurrentAccountResetApplicationRolePush(appId)) return true;
  return canCurrentAccountAccessApplicationByBase(appId, ["roles.view"]);
}

export async function canCurrentAccountResetApplicationRolePush(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["roles.resetPush"]);
}

export async function canCurrentAccountViewApplicationUsers(
  appId: string,
): Promise<boolean> {
  if (await canCurrentAccountRemoveApplicationUser(appId)) return true;
  if (await canCurrentAccountUpdateApplicationUserRole(appId)) return true;
  return canCurrentAccountAccessApplicationByBase(appId, [
    "account.view",
    "user.view",
  ]);
}

export async function canCurrentAccountRemoveApplicationUser(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, [
    "account.delete",
    "user.remove",
  ]);
}

export async function canCurrentAccountUpdateApplicationUserRole(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, [
    "account.role.update",
    "account.connection.assign",
    "user.updateRole",
    "user.role.assignPublicRoles",
    "user.role.assignPublicRequestableRoles",
    "user.role.assignRootRoles",
  ]);
}

export async function canCurrentAccountViewApplicationLogs(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["logs.view"]);
}

export async function canCurrentAccountViewApplicationDevLogs(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["devlogs.view"]);
}

export async function canCurrentAccountClearApplicationDevLogs(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(appId, ["devlogs.clear"]);
}

export async function canCurrentAccountViewApplication(
  appId: string,
): Promise<boolean> {
  return canCurrentAccountAccessApplicationByBase(
    appId,
    APPLICATION_VIEW_BASES,
  );
}

// ---------------------------------------------------------------------------
// Meta update (owner — name, description, icon, website only, no status)
// ---------------------------------------------------------------------------
