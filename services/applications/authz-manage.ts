"use server";

/*
::neup.documentation::application-authz-manage
::title Application Authz Management Service

Owns CRUD operations for application roles and permissions, plus the sync path that keeps role-permission snapshots and webhook payloads current.

::public

This service validates authz editor input, persists role and permission metadata, expands compatible role-permission scope rows, and revalidates the related management routes.

::public end

::private

The service stores `scope_for` / `scope_level` directly while deriving legacy approval values for compatibility with older consumers.

::private end

::end
*/

import {
  resolvePermissionSourceId,
  getLocalAuthzManagementError,
} from "@/services/applications/permission-source";
import { revalidatePath } from "next/cache";
import { permission } from "@neup/logica/permission";
import { Prisma } from "@neup/core/database/prisma";
import prisma from "@neup/core/database/prisma";
import {
  getActiveAccountId,
  getPersonalAccountId,
} from "@/services/account/verify";
import { logError } from "@/services/error-logger";
import { dispatchAuthzWebhook } from "./authz-webhook";
import {
  dispatchRoleUpdateWebhook,
  getRolePayload,
} from "./role-update-events";
import { applicationRolePermissions } from "@/services/applications/access-roles";
import {
  APPLICATION_PUBLIC_MANAGED_AND_ROOT_PERMISSION_DEFINITIONS,
  APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS,
  ROOT_APPLICATION_ROLES_MANAGE_PERMISSION,
  ROOT_APPLICATION_ROLES_RESET_PUSH_PERMISSION,
  ROOT_APPLICATION_ROLES_VIEW_PERMISSION,
  getApplicationPermissionNames,
  isBuiltInApplicationManagementPermissionName,
} from "@/services/applications/permission-definitions";
import {
  PERMISSION_ACQUISITION_TYPES,
  PERMISSION_APPROVAL_POLICIES,
} from "@/inapp/permissions/permission-catalog";
import { hasRootApplicationPermission } from "@/services/applications/manage";
import {
  revalidateApplicationConfigRoutes,
  revalidateApplicationPermissionsRoutes,
  revalidateApplicationRoleRoutes,
} from "@/services/applications/revalidate-routes";
import { buildAuthzEntityId } from "@/services/applications/identifiers";
import {
  extractApplicationAuthzConfig,
  normalizeConfiguredSelection,
  type ApplicationAuthzConfig,
} from "@/services/applications/authz-config";
import {
  AUTHZ_SCOPE_FOR_VALUES,
  AUTHZ_SCOPE_LEVEL_VALUES,
  deriveLegacyRoleScopesFromPolicy,
  getCompatibleRolePermissionScopePairs,
  getScopeLevelsFromStoredPolicy,
  getStoredPolicyForScopeLevel,
  normalizeAuthzScopeFor,
  normalizeAuthzScopeLevels,
  normalizeSingleAuthzScopeLevel,
  type AuthzScopeFor,
  type AuthzScopeLevel,
} from "@/services/applications/authz-scope-policy";
import {
  getAuthzScopePolicyColumnSupport,
  isMissingAuthzScopePolicyColumnError,
} from "@/services/applications/authz-scope-policy-columns";

const servicePermissions = [
  permission("application.roles.view.root", "for_individual", "service"),
  permission("application.roles.manage.root", "for_individual", "service"),
  permission("application.roles.resetPush.root", "for_individual", "service"),
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AppPermission = {
  id: string;
  name: string;
  description: string | null;
  scopeFor: AuthzScopeFor[];
  scopeLevel: AuthzScopeLevel[];
  acquisitionType: string | null;
  approvalPolicy: string | null;
  rules: string | null;
  status: string | null;
};

export type AppRole = {
  id: string;
  name: string;
  description: string | null;
  scopeFor: AuthzScopeFor[];
  scopeLevel: AuthzScopeLevel;
  acquisitionType: string;
  approvalPolicy: string;
  applicableFor: string[];
  permissions: AppPermission[];
};

type RawAppRoleRow = {
  id: string;
  name: string;
  description: string | null;
  scopeForText: string | null;
  scopeLevel: string | null;
  acquisitionType: string | null;
  approvalPolicy: string | null;
  applicableForText: string | null;
};

type RawManagedRoleRecord = {
  id: string;
  name: string | null;
  scopeForText: string | null;
  scopeLevelText: string | null;
  acquisitionType: string | null;
  approvalPolicy: string | null;
};

type RawAppPermissionRow = {
  roleId: string;
  id: string;
  name: string;
  description: string | null;
  scopeForText: string | null;
  scopeLevelText: string | null;
  acquisitionType: string | null;
  approvalPolicy: string | null;
  rules: string | null;
  status: string | null;
};

function parseStoredJsonText(
  value: string | null | undefined,
): Prisma.JsonValue | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed) as Prisma.JsonValue;
  } catch {
    return trimmed;
  }
}

function normalizeApplicableFor(
  value: Prisma.JsonValue | null | undefined,
): string[] {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function formatScopeFor(
  value: Prisma.JsonValue | null | undefined,
  allowMultiple = true,
): AuthzScopeFor[] {
  return normalizeAuthzScopeFor(value, allowMultiple);
}

function formatScopeLevels(
  value: Prisma.JsonValue | null | undefined,
): AuthzScopeLevel[] {
  return normalizeAuthzScopeLevels(value, true);
}

/*
::neup.documentation::application-managed-role-loader

Loads one authz role record for mutation flows.

The loader reads role scope policy from `scope_for` and `scope_level`.

::end
*/

async function loadManagedRoleRecord(
  tx: any,
  input: {
    roleId: string;
    appId?: string;
  },
): Promise<{
  id: string;
  name: string | null;
  scopeFor: Prisma.JsonValue | string | null;
  scopeLevel: Prisma.JsonValue | string | null;
  acquisitionType: string | null;
  approvalPolicy: string | null;
} | null> {
  const columnSupport = await getAuthzScopePolicyColumnSupport();
  const role = await tx.role.findFirst({
    where: {
      id: input.roleId,
      ...(input.appId ? { appId: input.appId } : {}),
    },
    select: columnSupport.role
      ? {
          id: true,
          name: true,
          scopeFor: true,
          scopeLevel: true,
          acquisitionType: true,
          approvalPolicy: true,
        }
      : {
          id: true,
          name: true,
          acquisitionType: true,
          approvalPolicy: true,
        },
  });

  if (!role) return null;

  return {
    id: role.id,
    name: (role as any).name ?? null,
    scopeFor: (role as any).scopeFor ?? null,
    scopeLevel: (role as any).scopeLevel ?? null,
    acquisitionType: role.acquisitionType ?? null,
    approvalPolicy: role.approvalPolicy ?? null,
  };
}

function formatRoleScopeLevel(
  value: string | null | undefined,
  acquisitionType?: string | null,
  approvalPolicy?: string | null,
): AuthzScopeLevel {
  const normalized = normalizeSingleAuthzScopeLevel(value);
  if (normalized !== "assignable.byTeam" || value === "assignable.byTeam") {
    return normalized;
  }

  return (
    getScopeLevelsFromStoredPolicy(acquisitionType, approvalPolicy)[0] ??
    "assignable.byTeam"
  );
}

function getPermissionScopeFor(record: {
  scopeFor?: Prisma.JsonValue | null;
}): AuthzScopeFor[] {
  return formatScopeFor(record.scopeFor);
}

function getPermissionScopeLevel(record: {
  scopeLevel?: Prisma.JsonValue | null;
  acquisitionType?: string | null;
  approvalPolicy?: string | null;
}): AuthzScopeLevel[] {
  const parsed = formatScopeLevels(record.scopeLevel);
  return parsed.length > 0
    ? parsed
    : getScopeLevelsFromStoredPolicy(
        record.acquisitionType,
        record.approvalPolicy,
      );
}

function getRoleScopeFor(record: {
  scopeFor?: Prisma.JsonValue | null;
}): AuthzScopeFor[] {
  return formatScopeFor(record.scopeFor);
}

function mapPermissionRecord(record: any): AppPermission {
  return {
    id: record.id,
    name: record.name,
    description: record.description ?? null,
    scopeFor: getPermissionScopeFor(record),
    scopeLevel: getPermissionScopeLevel(record),
    acquisitionType: record.acquisitionType ?? "assignment",
    approvalPolicy: record.approvalPolicy ?? "none",
    rules: record.rules ?? null,
    status: record.status ?? null,
  };
}

function getAppPermissionSelect(
  columnSupport: Awaited<ReturnType<typeof getAuthzScopePolicyColumnSupport>>,
) {
  return columnSupport.permission
    ? ({
        id: true,
        name: true,
        description: true,
        scopeFor: true,
        scopeLevel: true,
        approvalPolicy: true,
        rules: true,
        status: true,
      } as any)
    : ({
        id: true,
        name: true,
        description: true,
        acquisitionType: true,
        approvalPolicy: true,
        rules: true,
        status: true,
      } as any);
}

async function getExistingAppPermission(input: {
  appId: string;
  permissionId: string;
  name: string;
}): Promise<AppPermission | null> {
  const columnSupport = await getAuthzScopePolicyColumnSupport();
  const record = (await prisma.permission.findFirst({
    where: {
      appId: input.appId,
      OR: [{ id: input.permissionId }, { name: input.name }],
    },
    select: getAppPermissionSelect(columnSupport),
  })) as any;

  return record ? mapPermissionRecord(record) : null;
}

function mapRoleRecord(record: any): AppRole {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    scopeFor: getRoleScopeFor(record),
    scopeLevel: formatRoleScopeLevel(
      record.scopeLevel,
      record.acquisitionType,
      record.approvalPolicy,
    ),
    acquisitionType: record.acquisitionType ?? "assignment",
    approvalPolicy: record.approvalPolicy ?? "none",
    applicableFor: normalizeApplicableFor(record.applicableFor),
    permissions: record.permissionMappings.flatMap(
      (mapping: any): AppPermission[] => {
        const permission = mapping.permission;
        if (!permission?.id || !permission?.name) return [];
        return [mapPermissionRecord(permission)];
      },
    ),
  };
}

async function loadAppRolesWithMalformedJsonFallback(
  appId: string,
  columnSupport: Awaited<ReturnType<typeof getAuthzScopePolicyColumnSupport>>,
): Promise<AppRole[]> {
  const roleScopePolicySelect = columnSupport.role
    ? Prisma.sql`r."scope_for"::text AS "scopeForText", r."scope_level" AS "scopeLevel",`
    : Prisma.sql`NULL::text AS "scopeForText", NULL::text AS "scopeLevel",`;
  const permissionScopePolicySelect = columnSupport.permission
    ? Prisma.sql`p."scope_for"::text AS "scopeForText", p."scope_level"::text AS "scopeLevelText",`
    : Prisma.sql`NULL::text AS "scopeForText", NULL::text AS "scopeLevelText",`;

  const roleRows = await prisma.$queryRaw<RawAppRoleRow[]>(Prisma.sql`
    SELECT
      r."id",
      r."name",
      r."description",
      ${roleScopePolicySelect}
      r."acquisition_type" AS "acquisitionType",
      r."approval_policy" AS "approvalPolicy",
      r."applicable_for"::text AS "applicableForText"
    FROM "roles" r
    WHERE r."app_id" = ${appId}
    ORDER BY r."name" ASC
  `);

  const roleIds = roleRows.map((row) => row.id);
  const permissionRows =
    roleIds.length > 0
      ? await prisma.$queryRaw<RawAppPermissionRow[]>(Prisma.sql`
        SELECT
          rpm."role_id" AS "roleId",
          p."id",
          p."name",
          p."description",
          ${permissionScopePolicySelect}
          NULL::text AS "acquisitionType",
          p."approval_policy" AS "approvalPolicy",
          p."rules",
          p."status"
        FROM "role_permissions" rpm
        INNER JOIN "permissions" p ON p."id" = rpm."permission_id"
        WHERE rpm."role_id" IN (${Prisma.join(roleIds)})
        ORDER BY rpm."created_at" ASC
      `)
      : [];

  const permissionsByRoleId = new Map<string, AppPermission[]>();
  for (const row of permissionRows) {
    const permission = mapPermissionRecord({
      id: row.id,
      name: row.name,
      description: row.description,
      scopeFor: parseStoredJsonText(row.scopeForText),
      scopeLevel: parseStoredJsonText(row.scopeLevelText),
      acquisitionType: row.acquisitionType,
      approvalPolicy: row.approvalPolicy,
      rules: row.rules,
      status: row.status,
    });
    const existing = permissionsByRoleId.get(row.roleId);
    if (existing) {
      existing.push(permission);
    } else {
      permissionsByRoleId.set(row.roleId, [permission]);
    }
  }

  return roleRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    scopeFor: getRoleScopeFor({
      scopeFor: parseStoredJsonText(row.scopeForText),
    }),
    scopeLevel: formatRoleScopeLevel(
      row.scopeLevel,
      row.acquisitionType,
      row.approvalPolicy,
    ),
    acquisitionType: row.acquisitionType ?? "assignment",
    approvalPolicy: row.approvalPolicy ?? "none",
    applicableFor: normalizeApplicableFor(
      parseStoredJsonText(row.applicableForText),
    ),
    permissions: permissionsByRoleId.get(row.id) ?? [],
  }));
}

function parseScopeForInput(
  value: string[] | undefined,
  allowMultiple = true,
): AuthzScopeFor[] {
  return normalizeAuthzScopeFor(value, allowMultiple);
}

function parsePermissionScopeLevelInput(
  value: string[] | undefined,
): AuthzScopeLevel[] {
  return normalizeAuthzScopeLevels(value, true);
}

function parseRoleScopeLevelInput(value: string | undefined): AuthzScopeLevel {
  return normalizeSingleAuthzScopeLevel(value);
}

function validatePermissionScopeForInput(
  value: string[] | undefined,
): AuthzScopeFor[] {
  const tokens = parseScopeForInput(value, true);
  if (tokens.length === 0) {
    throw new Error(
      `Permission scope_for must use one or more of: ${AUTHZ_SCOPE_FOR_VALUES.join(", ")}.`,
    );
  }
  return tokens;
}

function validatePermissionScopeLevelInput(
  value: string[] | undefined,
): AuthzScopeLevel[] {
  const tokens = parsePermissionScopeLevelInput(value);
  if (tokens.length === 0) {
    throw new Error(
      `Permission scope_level must use one or more of: ${AUTHZ_SCOPE_LEVEL_VALUES.join(", ")}.`,
    );
  }
  return tokens;
}

function validateRoleScopeForInput(
  value: string[] | undefined,
): AuthzScopeFor[] {
  const tokens = parseScopeForInput(value, true);
  if (tokens.length === 0) {
    throw new Error(
      `Role scope_for must use one or more of: ${AUTHZ_SCOPE_FOR_VALUES.join(", ")}.`,
    );
  }
  return tokens;
}

function validateRoleScopeLevelInput(
  value: string | undefined,
): AuthzScopeLevel {
  const token = parseRoleScopeLevelInput(value);
  if (!AUTHZ_SCOPE_LEVEL_VALUES.includes(token)) {
    throw new Error(
      `Role scope_level must use one of: ${AUTHZ_SCOPE_LEVEL_VALUES.join(", ")}.`,
    );
  }
  return token;
}

function normalizePermissionAcquisitionType(
  value: string | null | undefined,
): string {
  const normalized = (value ?? "").trim();
  return PERMISSION_ACQUISITION_TYPES.includes(
    normalized as (typeof PERMISSION_ACQUISITION_TYPES)[number],
  )
    ? normalized
    : "assignment";
}

function normalizePermissionApprovalPolicy(
  value: string | null | undefined,
): string {
  const normalized = (value ?? "").trim();
  return PERMISSION_APPROVAL_POLICIES.includes(
    normalized as (typeof PERMISSION_APPROVAL_POLICIES)[number],
  )
    ? normalized
    : "none";
}

async function getApplicationAuthzConfigForValidation(
  appId: string,
): Promise<ApplicationAuthzConfig> {
  const application = await prisma.application.findUnique({
    where: { id: appId },
    select: { details: true },
  });

  return extractApplicationAuthzConfig(application?.details);
}

export async function getAppDefaultRoleId(
  appId: string,
): Promise<string | null> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return null;

  try {
    const app = await prisma.application.findUnique({
      where: { id: appId },
      select: { defaultRoleId: true },
    });
    return app?.defaultRoleId ?? null;
  } catch (error) {
    await logError("database", error, `getAppDefaultRoleId:${appId}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Auth guard
// ---------------------------------------------------------------------------

const GLOBAL_AUTHZ_APP_ID = "neup.account";
const GLOBAL_AUTHZ_SYSTEM_ROLE_IDS = new Set([
  "application.owner",
  "application.manage",
]);
const AUTHZ_SYSTEM_SYNC_TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;
type ApplicationManagementPermissionDefinition = {
  id: string;
  name: string;
  description: string;
  scopeFor: AuthzScopeFor[];
  scopeLevel: AuthzScopeLevel[];
};

type RolePermissionMappingRow = {
  roleId: string;
  permissionId: string;
  scopeFor: AuthzScopeFor;
  scopeLevel: AuthzScopeLevel;
};

function getApplicationManagementPermissionDefinitions(): ApplicationManagementPermissionDefinition[] {
  return APPLICATION_PUBLIC_MANAGED_AND_ROOT_PERMISSION_DEFINITIONS.map(
    (permission, index) => ({
      id: `cap-appmanage-${index + 1}-${permission.name
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+@base/g, "")
        .toLowerCase()}`,
      ...permission,
    }),
  );
}

function normalizeStringSet(value: unknown): Set<string> {
  const values = Array.isArray(value) ? value : [];
  return new Set(
    values
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean),
  );
}

function equalStringSets(
  actual: unknown,
  expected: readonly string[],
): boolean {
  const actualSet = normalizeStringSet(actual);
  const expectedSet = new Set(expected);
  if (actualSet.size !== expectedSet.size) return false;

  for (const item of expectedSet) {
    if (!actualSet.has(item)) return false;
  }

  return true;
}

function rolePermissionMappingKey(row: {
  roleId: string;
  permissionId: string;
  scopeFor: string;
  scopeLevel: string;
}): string {
  return `${row.roleId}\u0000${row.permissionId}\u0000${row.scopeFor}\u0000${row.scopeLevel}`;
}

function getSystemRoleScopeFor(roleId: string): AuthzScopeFor[] {
  void roleId;
  return ["for_individual"];
}

function getSystemRoleScopeLevel(roleId: string): AuthzScopeLevel {
  if (roleId === "application.manage") return "assignable.byRoot";
  return "assignable.byTeam";
}

function isGlobalAuthzSystemRole(roleId: string): boolean {
  return GLOBAL_AUTHZ_SYSTEM_ROLE_IDS.has(roleId);
}

async function isSystemManagedPermission(
  appId: string,
  permissionId: string,
): Promise<boolean> {
  if (appId !== GLOBAL_AUTHZ_APP_ID) return false;

  const permission = await prisma.permission.findFirst({
    where: { id: permissionId, appId },
    select: { name: true },
  });

  return (
    !!permission &&
    isBuiltInApplicationManagementPermissionName(permission.name)
  );
}

async function upsertPermissionsForApp(
  tx: any,
  appId: string,
  definitions: Array<{
    id: string;
    name: string;
    description: string;
    scopeFor: AuthzScopeFor[];
    scopeLevel: AuthzScopeLevel[];
  }>,
): Promise<Array<{ id: string; name: string }>> {
  if (definitions.length === 0) return [];
  const columnSupport = await getAuthzScopePolicyColumnSupport();
  const rows = definitions.map((definition) => {
    const policy = getStoredPolicyForScopeLevel(
      definition.scopeLevel[0] ?? "assignable.byTeam",
    );
    return columnSupport.permission
      ? Prisma.sql`(${definition.id}, ${definition.name}, ${definition.description}, ${appId}, ${JSON.stringify(definition.scopeFor)}::jsonb, ${JSON.stringify(definition.scopeLevel)}::jsonb, ${policy.approvalPolicy})`
      : Prisma.sql`(${definition.id}, ${definition.name}, ${definition.description}, ${appId}, ${policy.approvalPolicy})`;
  });
  // Preserve existing IDs because application roles may already reference them.
  return tx.$queryRaw(Prisma.sql`
    INSERT INTO "permissions" (
      "id", "name", "description", "app_id",
      ${columnSupport.permission ? Prisma.sql`"scope_for", "scope_level",` : Prisma.empty}
      "approval_policy"
    ) VALUES ${Prisma.join(rows)}
    ON CONFLICT ("name", "app_id") DO UPDATE SET
      "description" = EXCLUDED."description",
      ${columnSupport.permission ? Prisma.sql`"scope_for" = EXCLUDED."scope_for", "scope_level" = EXCLUDED."scope_level",` : Prisma.empty}
      "approval_policy" = EXCLUDED."approval_policy"
    RETURNING "id", "name"
  `);
}

async function syncRolePermissionMappings(
  tx: any,
  roleId: string,
  permissionIds: string[],
): Promise<void> {
  const columnSupport = await getAuthzScopePolicyColumnSupport();
  const role = await loadManagedRoleRecord(tx, { roleId });

  if (!role || permissionIds.length === 0) {
    await tx.rolePermission.deleteMany({ where: { roleId } });
    return;
  }

  const roleScopeFor = getRoleScopeFor(role);
  const roleScopeLevel = formatRoleScopeLevel(
    (role as any).scopeLevel,
    role.acquisitionType,
    role.approvalPolicy,
  );
  const permissions = await tx.permission.findMany({
    where: { id: { in: permissionIds } },
    select: columnSupport.permission
      ? { id: true, scopeFor: true, scopeLevel: true, approvalPolicy: true }
      : { id: true, acquisitionType: true, approvalPolicy: true },
  });

  const rows: RolePermissionMappingRow[] = permissions.flatMap(
    (permission: any) =>
      getCompatibleRolePermissionScopePairs({
        roleScopeFor,
        roleScopeLevel,
        permissionScopeFor: getPermissionScopeFor(permission),
        permissionScopeLevels: getPermissionScopeLevel(permission),
      }).map((pair) => ({
        roleId,
        permissionId: permission.id,
        scopeFor: pair.scopeFor,
        scopeLevel: pair.scopeLevel,
      })),
  );

  const existingRows = await tx.rolePermission.findMany({
    where: { roleId },
    select: {
      roleId: true,
      permissionId: true,
      scopeFor: true,
      scopeLevel: true,
    },
  });
  const existingKeys = new Set(existingRows.map(rolePermissionMappingKey));
  const nextKeys = new Set(rows.map(rolePermissionMappingKey));
  const mappingsCurrent =
    existingKeys.size === nextKeys.size &&
    Array.from(nextKeys).every((key) => existingKeys.has(key));

  if (mappingsCurrent) return;

  await tx.rolePermission.deleteMany({ where: { roleId } });
  if (rows.length === 0) return;

  await tx.rolePermission.createMany({
    data: rows,
    skipDuplicates: true,
  });
}

async function syncRolePermissionsDenormalized(
  tx: any,
  roleId: string,
): Promise<void> {
  const mappedPermissions = await tx.rolePermission.findMany({
    where: { roleId },
    select: {
      permission: {
        select: { name: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const permissions = Array.from(
    new Set(
      mappedPermissions
        .map((row: { permission: { name: string } }) => row.permission?.name)
        .filter(
          (permissionValue: unknown): permissionValue is string =>
            typeof permissionValue === "string" && permissionValue.length > 0,
        ),
    ),
  );

  await tx.role.update({
    where: { id: roleId },
    data: { permissions },
  });
}

async function syncAllRolePermissionsDenormalized(
  tx: any,
  appId: string,
): Promise<void> {
  const roles = await tx.role.findMany({
    where: { appId },
    select: { id: true },
  });

  for (const role of roles) {
    await syncRolePermissionsDenormalized(tx, role.id);
  }
}

async function getMappedRoleIdsForPermission(
  permissionId: string,
): Promise<string[]> {
  const mappings = await prisma.rolePermission.findMany({
    where: { permissionId },
    select: { roleId: true },
  });

  return Array.from(
    new Set(mappings.map((mapping) => mapping.roleId).filter(Boolean)),
  );
}

async function areApplicationManagementRolesCurrent(
  permissionDefinitions: ApplicationManagementPermissionDefinition[],
): Promise<boolean> {
  const columnSupport = await getAuthzScopePolicyColumnSupport();
  const expectedPermissionNames = permissionDefinitions.map(
    (permission) => permission.name,
  );
  const expectedPermissionByName = new Map(
    permissionDefinitions.map((permission) => [permission.name, permission]),
  );
  const permissions = (await prisma.permission.findMany({
    where: {
      appId: GLOBAL_AUTHZ_APP_ID,
      name: { in: expectedPermissionNames },
    },
    select: columnSupport.permission
      ? {
          id: true,
          name: true,
          description: true,
          scopeFor: true,
          scopeLevel: true,
          approvalPolicy: true,
        }
      : { id: true, name: true, description: true, approvalPolicy: true },
  })) as any[];

  if (permissions.length !== expectedPermissionNames.length) return false;

  const permissionIdByName = new Map<string, string>();
  for (const permissionRecord of permissions) {
    const expected = expectedPermissionByName.get(permissionRecord.name);
    if (!expected) return false;
    if (permissionRecord.description !== expected.description) return false;
    if (
      permissionRecord.approvalPolicy !==
      getStoredPolicyForScopeLevel(
        expected.scopeLevel[0] ?? "assignable.byTeam",
      ).approvalPolicy
    ) {
      return false;
    }
    if (columnSupport.permission) {
      if (!equalStringSets(permissionRecord.scopeFor, expected.scopeFor))
        return false;
      if (!equalStringSets(permissionRecord.scopeLevel, expected.scopeLevel))
        return false;
    }
    permissionIdByName.set(permissionRecord.name, permissionRecord.id);
  }

  const roleIds = Array.from(GLOBAL_AUTHZ_SYSTEM_ROLE_IDS);
  const roles = (await prisma.role.findMany({
    where: {
      id: { in: roleIds },
      appId: GLOBAL_AUTHZ_APP_ID,
    },
    select: columnSupport.role
      ? {
          id: true,
          name: true,
          description: true,
          scopeFor: true,
          scopeLevel: true,
          acquisitionType: true,
          approvalPolicy: true,
          permissions: true,
        }
      : {
          id: true,
          name: true,
          description: true,
          acquisitionType: true,
          approvalPolicy: true,
          permissions: true,
        },
  })) as any[];

  if (roles.length !== roleIds.length) return false;

  const expectedMappingKeys = new Set<string>();
  for (const role of roles) {
    const roleScopeFor = getSystemRoleScopeFor(role.id);
    const roleScopeLevel = getSystemRoleScopeLevel(role.id);
    const allowedDefinitions =
      role.id === "application.owner"
        ? APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS
        : permissionDefinitions;
    // The writer keeps only permissions with a compatible mapping for this role.
    const expectedPermissionNamesForRole = allowedDefinitions
      .filter(
        (permission) =>
          getCompatibleRolePermissionScopePairs({
            roleScopeFor,
            roleScopeLevel,
            permissionScopeFor: permission.scopeFor,
            permissionScopeLevels: permission.scopeLevel,
          }).length > 0,
      )
      .map((permission) => permission.name);
    const expectedDescription =
      role.id === "application.owner"
        ? "Full ownership of an application."
        : "Manage application settings, roles, and permissions.";

    if (role.name !== role.id) return false;
    if (role.description !== expectedDescription) return false;
    if (role.acquisitionType !== "system_generated") return false;
    if (role.approvalPolicy !== "none") return false;
    if (!equalStringSets(role.permissions, expectedPermissionNamesForRole))
      return false;
    if (columnSupport.role) {
      if (!equalStringSets(role.scopeFor, roleScopeFor)) return false;
      if (role.scopeLevel !== roleScopeLevel) return false;
    }

    for (const permissionName of expectedPermissionNamesForRole) {
      const permission = expectedPermissionByName.get(permissionName);
      const permissionId = permissionIdByName.get(permissionName);
      if (!permission || !permissionId) return false;

      for (const pair of getCompatibleRolePermissionScopePairs({
        roleScopeFor,
        roleScopeLevel,
        permissionScopeFor: permission.scopeFor,
        permissionScopeLevels: permission.scopeLevel,
      })) {
        expectedMappingKeys.add(
          rolePermissionMappingKey({
            roleId: role.id,
            permissionId,
            scopeFor: pair.scopeFor,
            scopeLevel: pair.scopeLevel,
          }),
        );
      }
    }
  }

  const mappings = await prisma.rolePermission.findMany({
    where: { roleId: { in: roleIds } },
    select: {
      roleId: true,
      permissionId: true,
      scopeFor: true,
      scopeLevel: true,
    },
  });
  const actualMappingKeys = new Set(mappings.map(rolePermissionMappingKey));
  return (
    actualMappingKeys.size === expectedMappingKeys.size &&
    Array.from(expectedMappingKeys).every((key) => actualMappingKeys.has(key))
  );
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function validateRolePermissionSelection(
  tx: any,
  appId: string,
  permissionIds: string[],
  rolePolicy?: { scopeFor: AuthzScopeFor[]; scopeLevel: AuthzScopeLevel },
): Promise<string | null> {
  if (permissionIds.length === 0) return null;
  const columnSupport = await getAuthzScopePolicyColumnSupport();

  const permissions = await tx.permission.findMany({
    where: {
      id: { in: permissionIds },
      appId: await resolvePermissionSourceId(appId, tx),
    },
    select: columnSupport.permission
      ? {
          id: true,
          name: true,
          scopeFor: true,
          scopeLevel: true,
          approvalPolicy: true,
        }
      : { id: true, name: true, acquisitionType: true, approvalPolicy: true },
  });

  if (permissions.length !== permissionIds.length) {
    return "One or more permissions do not belong to this application.";
  }

  if (!rolePolicy) return null;

  const incompatible = permissions.filter(
    (permission: any) =>
      getCompatibleRolePermissionScopePairs({
        roleScopeFor: rolePolicy.scopeFor,
        roleScopeLevel: rolePolicy.scopeLevel,
        permissionScopeFor: getPermissionScopeFor(permission),
        permissionScopeLevels: getPermissionScopeLevel(permission),
      }).length === 0,
  );

  if (incompatible.length > 0) {
    return `Role scope_for and scope_level are incompatible with: ${incompatible.map((permission: any) => permission.name).join(", ")}.`;
  }

  return null;
}

let applicationManagementRolesInFlight: Promise<void> | null = null;

async function ensureApplicationManagementRoles(): Promise<void> {
  // Share only in-flight work, not authorization results or a permanent success cache.
  if (!applicationManagementRolesInFlight) {
    applicationManagementRolesInFlight =
      syncApplicationManagementRoles().finally(() => {
        applicationManagementRolesInFlight = null;
      });
  }
  return applicationManagementRolesInFlight;
}

async function syncApplicationManagementRoles(): Promise<void> {
  const permissionDefinitions = getApplicationManagementPermissionDefinitions();
  if (await areApplicationManagementRolesCurrent(permissionDefinitions)) return;

  await prisma.$transaction(async (tx) => {
    const permissions = await upsertPermissionsForApp(
      tx,
      GLOBAL_AUTHZ_APP_ID,
      permissionDefinitions,
    );
    let columnSupport = await getAuthzScopePolicyColumnSupport();

    for (const roleId of ["application.owner", "application.manage"]) {
      const buildData = (includeScopePolicyColumns: boolean) => ({
        name: roleId,
        description:
          roleId === "application.owner"
            ? "Full ownership of an application."
            : "Manage application settings, roles, and permissions.",
        appId: GLOBAL_AUTHZ_APP_ID,
        ...(includeScopePolicyColumns
          ? {
              scopeFor: getSystemRoleScopeFor(roleId),
              scopeLevel: getSystemRoleScopeLevel(roleId),
            }
          : {}),
        acquisitionType: "system_generated",
        approvalPolicy: "none",
      });

      try {
        await tx.role.upsert({
          where: { id: roleId },
          update: buildData(columnSupport.role) as any,
          create: {
            id: roleId,
            ...buildData(columnSupport.role),
          } as any,
        });
      } catch (error) {
        if (
          !columnSupport.role ||
          !isMissingAuthzScopePolicyColumnError(error)
        ) {
          throw error;
        }

        columnSupport = { ...columnSupport, role: false };
        await tx.role.upsert({
          where: { id: roleId },
          update: buildData(false) as any,
          create: {
            id: roleId,
            ...buildData(false),
          } as any,
        });
      }
    }

    for (const roleId of ["application.owner", "application.manage"]) {
      const allowedPermissionNames =
        roleId === "application.owner"
          ? new Set(
              APPLICATION_SYSTEM_OWNER_PERMISSION_DEFINITIONS.map(
                (permission) => permission.name,
              ),
            )
          : null;
      const permissionIds = permissions
        .filter(
          (permission) =>
            !allowedPermissionNames ||
            allowedPermissionNames.has(permission.name),
        )
        .map((permission) => permission.id);
      await syncRolePermissionMappings(tx, roleId, permissionIds);
      await syncRolePermissionsDenormalized(tx, roleId);
    }
  }, AUTHZ_SYSTEM_SYNC_TRANSACTION_OPTIONS);
}

async function assertCanViewAuthz(
  appId: string,
): Promise<{ accountId: string } | { error: string }> {
  const accountId = await getActiveAccountId();
  if (!accountId) return { error: "Not signed in." };

  // Ensure management roles/permissions are always present in authz tables.
  await ensureApplicationManagementRoles();

  const isRootViewer = await hasRootApplicationPermission(
    ROOT_APPLICATION_ROLES_VIEW_PERMISSION,
  );
  if (isRootViewer) return { accountId };

  const personalAccountId = await getPersonalAccountId();
  const scopedViewPermissions = getApplicationPermissionNames(
    ["roles.view", "roles.manage", "roles.resetPush"],
    [
      personalAccountId && personalAccountId === accountId
        ? "public"
        : "managed",
    ],
  );

  const grants = await prisma.accessApplication.findMany({
    where: {
      member: { individualProfile: { accountId } },
      applicationId: appId,
    },
    select: { role: true },
  });

  const hasScopedViewPermission = grants.some((grant) => {
    const permissionNames = applicationRolePermissions(grant.role);
    return scopedViewPermissions.some((permissionName) =>
      permissionNames.includes(permissionName),
    );
  });

  if (!hasScopedViewPermission) return { error: "Permission denied." };
  return { accountId };
}

async function assertCanManageAuthz(
  appId: string,
  allowSharedSourceConfiguration = false,
): Promise<{ accountId: string } | { error: string }> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return auth;
  if (!allowSharedSourceConfiguration) {
    const error = await getLocalAuthzManagementError(appId);
    if (error) return { error };
  }

  const isRootManager = await hasRootApplicationPermission(
    ROOT_APPLICATION_ROLES_MANAGE_PERMISSION,
  );
  if (isRootManager) return auth;

  const personalAccountId = await getPersonalAccountId();
  const scopedManagePermissions = getApplicationPermissionNames(
    ["roles.manage"],
    [
      personalAccountId && personalAccountId === auth.accountId
        ? "public"
        : "managed",
    ],
  );

  const grants = await prisma.accessApplication.findMany({
    where: {
      member: { individualProfile: { accountId: auth.accountId } },
      applicationId: appId,
    },
    select: { role: true },
  });

  const hasScopedManagePermission = grants.some((grant) => {
    const permissionNames = applicationRolePermissions(grant.role);
    return scopedManagePermissions.some((permissionName) =>
      permissionNames.includes(permissionName),
    );
  });

  if (!hasScopedManagePermission) return { error: "Permission denied." };
  return auth;
}

async function assertCanResetAuthzPush(
  appId: string,
): Promise<{ accountId: string } | { error: string }> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return auth;
  const error = await getLocalAuthzManagementError(appId);
  if (error) return { error };

  const isRootManager = await hasRootApplicationPermission(
    ROOT_APPLICATION_ROLES_RESET_PUSH_PERMISSION,
  );
  if (isRootManager) return auth;

  const personalAccountId = await getPersonalAccountId();
  const scopedResetPermissions = getApplicationPermissionNames(
    ["roles.resetPush"],
    [
      personalAccountId && personalAccountId === auth.accountId
        ? "public"
        : "managed",
    ],
  );

  const grants = await prisma.accessApplication.findMany({
    where: {
      member: { individualProfile: { accountId: auth.accountId } },
      applicationId: appId,
    },
    select: { role: true },
  });

  const hasScopedResetPermission = grants.some((grant) => {
    const permissionNames = applicationRolePermissions(grant.role);
    return scopedResetPermissions.some((permissionName) =>
      permissionNames.includes(permissionName),
    );
  });

  if (!hasScopedResetPermission) return { error: "Permission denied." };
  return auth;
}

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

export async function getAppPermissions(
  appId: string,
): Promise<AppPermission[]> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return [];

  try {
    const columnSupport = await getAuthzScopePolicyColumnSupport();
    const records = (await prisma.permission.findMany({
      where: { appId: await resolvePermissionSourceId(appId) },
      orderBy: { name: "asc" },
      select: getAppPermissionSelect(columnSupport),
    })) as Array<any>;
    return records.map(mapPermissionRecord);
  } catch (error) {
    await logError("database", error, `getAppPermissions:${appId}`);
    return [];
  }
}

export async function createAppPermission(input: {
  appId: string;
  name: string;
  description?: string;
  scopeFor?: string[];
  scopeLevel?: string[];
  rules?: string;
  status?: string;
}): Promise<{
  success: boolean;
  permission?: AppPermission;
  existing?: boolean;
  error?: string;
}> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  const name = input.name.trim();
  if (!name) return { success: false, error: "Permission title is required." };
  let permissionId = "";
  try {
    permissionId = buildAuthzEntityId(input.appId, name);
  } catch {
    return {
      success: false,
      error: "Permission title must include letters or numbers.",
    };
  }

  const existing = await getExistingAppPermission({
    appId: input.appId,
    permissionId,
    name,
  });
  if (existing) {
    return { success: true, permission: existing, existing: true };
  }

  try {
    const scopeFor = validatePermissionScopeForInput(input.scopeFor);
    const scopeLevel = validatePermissionScopeLevelInput(input.scopeLevel);
    const storedPolicy = getStoredPolicyForScopeLevel(
      scopeLevel[0] ?? "assignable.byTeam",
    );
    const columnSupport = await getAuthzScopePolicyColumnSupport();

    const record = (await prisma.permission.create({
      data: {
        id: permissionId,
        name,
        description: input.description?.trim() || null,
        ...(columnSupport.permission ? { scopeFor, scopeLevel } : {}),
        approvalPolicy: storedPolicy.approvalPolicy,
        rules: input.rules?.trim() || null,
        status: input.status?.trim() || null,
        appId: input.appId,
      } as any,
      select: getAppPermissionSelect(columnSupport),
    })) as any;

    revalidatePath(`/connections/${input.appId}`);
    revalidatePath("/application", "layout");
    return {
      success: true,
      permission: mapPermissionRecord(record),
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existingAfterRace = await getExistingAppPermission({
        appId: input.appId,
        permissionId,
        name,
      });
      if (existingAfterRace)
        return { success: true, permission: existingAfterRace, existing: true };

      return {
        success: false,
        error:
          "A permission with this title already exists for this application.",
      };
    }

    await logError("database", error, `createAppPermission:${input.appId}`);
    return { success: false, error: "Failed to create permission." };
  }
}

export async function updateAppPermission(input: {
  appId: string;
  permissionId: string;
  description?: string;
  scopeFor?: string[];
  scopeLevel?: string[];
  rules?: string;
  status?: string;
}): Promise<{
  success: boolean;
  permission?: AppPermission;
  error?: string;
}> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (await isSystemManagedPermission(input.appId, input.permissionId)) {
      return {
        success: false,
        error: "This system-managed permission cannot be edited.",
      };
    }

    const scopeFor = validatePermissionScopeForInput(input.scopeFor);
    const scopeLevel = validatePermissionScopeLevelInput(input.scopeLevel);
    const storedPolicy = getStoredPolicyForScopeLevel(
      scopeLevel[0] ?? "assignable.byTeam",
    );
    const columnSupport = await getAuthzScopePolicyColumnSupport();

    const record = await prisma.$transaction(async (tx) => {
      const existing = await tx.permission.findFirst({
        where: { id: input.permissionId, appId: input.appId },
        select: { id: true },
      });
      if (!existing) throw new Error("Permission not found.");

      const updated = (await tx.permission.update({
        where: { id: input.permissionId },
        data: {
          description: input.description?.trim() || null,
          ...(columnSupport.permission ? { scopeFor, scopeLevel } : {}),
          approvalPolicy: storedPolicy.approvalPolicy,
          rules: input.rules?.trim() || null,
          status: input.status?.trim() || null,
        } as any,
        select: columnSupport.permission
          ? ({
              id: true,
              name: true,
              description: true,
              scopeFor: true,
              scopeLevel: true,
              approvalPolicy: true,
              rules: true,
              status: true,
            } as any)
          : ({
              id: true,
              name: true,
              description: true,
              acquisitionType: true,
              approvalPolicy: true,
              rules: true,
              status: true,
            } as any),
      })) as any;

      const affectedRoles = await tx.rolePermission.findMany({
        where: { permissionId: input.permissionId },
        select: { roleId: true },
        distinct: ["roleId"],
      });
      for (const { roleId } of affectedRoles) {
        const mappings = await tx.rolePermission.findMany({
          where: { roleId },
          select: { permissionId: true },
        });
        await syncRolePermissionMappings(
          tx,
          roleId,
          Array.from(new Set(mappings.map((row) => row.permissionId))),
        );
        await syncRolePermissionsDenormalized(tx, roleId);
        await tx.role.update({
          where: { id: roleId },
          data: { pushed: false },
        });
      }
      return updated;
    });

    revalidatePath(`/connections/${input.appId}`);
    revalidatePath("/application", "layout");
    return {
      success: true,
      permission: mapPermissionRecord(record),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    await logError("database", error, `updateAppPermission:${input.appId}`);
    return { success: false, error: message || "Failed to update permission." };
  }
}

export async function deleteAppPermission(input: {
  appId: string;
  permissionId: string;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (await isSystemManagedPermission(input.appId, input.permissionId)) {
      return {
        success: false,
        error: "This system-managed permission cannot be removed.",
      };
    }

    const affectedRoleIds = await getMappedRoleIdsForPermission(
      input.permissionId,
    );

    await prisma.$transaction(async (tx) => {
      await tx.permission.delete({
        where: { id: input.permissionId, appId: input.appId },
      });
      for (const roleId of affectedRoleIds) {
        await syncRolePermissionsDenormalized(tx, roleId);
        await tx.role.update({
          where: { id: roleId },
          data: { pushed: false },
        });
      }
    });

    revalidatePath(`/connections/${input.appId}`);
    revalidatePath("/application", "layout");
    return { success: true };
  } catch (error) {
    await logError("database", error, `deleteAppPermission:${input.appId}`);
    return { success: false, error: "Failed to delete permission." };
  }
}

export async function getAppRoleAccountCount(
  appId: string,
  roleId: string,
): Promise<number> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return 0;

  try {
    const grantedRows = await prisma.accessConnection.findMany({
      where: { applicationId: appId, roleId },
      select: { memberAccountId: true },
    });
    const grantedAccountIds = Array.from(
      new Set(
        grantedRows.map((row) => row.memberAccountId.trim()).filter(Boolean),
      ),
    );

    return await prisma.connection.count({
      where: {
        appId,
        ...(grantedAccountIds.length > 0
          ? { accountId: { in: grantedAccountIds } }
          : { id: "__none__" }),
      },
    });
  } catch (error) {
    await logError(
      "database",
      error,
      `getAppRoleAccountCount:${appId}:${roleId}`,
    );
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

export async function getAppRoles(appId: string): Promise<AppRole[]> {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return [];

  try {
    const columnSupport = await getAuthzScopePolicyColumnSupport();
    const roles = (await prisma.role.findMany({
      where: { appId },
      orderBy: { name: "asc" },
      select: columnSupport.role
        ? {
            id: true,
            name: true,
            description: true,
            scopeFor: true,
            scopeLevel: true,
            acquisitionType: true,
            approvalPolicy: true,
            applicableFor: true,
            permissionMappings: {
              orderBy: { createdAt: "asc" },
              select: {
                permission: {
                  select: {
                    id: true,
                    name: true,
                    description: true,
                    scopeFor: true,
                    scopeLevel: true,
                    approvalPolicy: true,
                    rules: true,
                    status: true,
                  } as any,
                },
              },
            },
          }
        : {
            id: true,
            name: true,
            description: true,
            acquisitionType: true,
            approvalPolicy: true,
            applicableFor: true,
            permissionMappings: {
              orderBy: { createdAt: "asc" },
              select: {
                permission: {
                  select: {
                    id: true,
                    name: true,
                    description: true,
                    acquisitionType: true,
                    approvalPolicy: true,
                    rules: true,
                    status: true,
                  } as any,
                },
              },
            },
          },
    })) as Array<any>;

    return roles.map(mapRoleRecord);
  } catch (error) {
    await logError("database", error, `getAppRoles:${appId}`);
    return [];
  }
}

export async function createAppRole(input: {
  appId: string;
  name: string;
  description?: string;
  scopeFor?: string[];
  scopeLevel?: string;
  applicableFor?: string[];
  permissionIds?: string[];
}): Promise<{ success: boolean; role?: AppRole; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  const name = input.name.trim();
  if (!name) return { success: false, error: "Role title is required." };
  let roleId = "";
  try {
    roleId = buildAuthzEntityId(input.appId, name);
  } catch {
    return {
      success: false,
      error: "Role title must include letters or numbers.",
    };
  }

  const existing = await prisma.role.findUnique({
    where: { id: roleId },
    select: { id: true },
  });
  if (existing) {
    return {
      success: false,
      error: `A role with this title already exists for this application.`,
    };
  }

  try {
    const scopeFor = validateRoleScopeForInput(input.scopeFor);
    const scopeLevel = validateRoleScopeLevelInput(input.scopeLevel);
    const storedPolicy = getStoredPolicyForScopeLevel(scopeLevel);
    const columnSupport = await getAuthzScopePolicyColumnSupport();
    const authzConfig = await getApplicationAuthzConfigForValidation(
      input.appId,
    );
    const allowedApplicableForKeys = authzConfig.applicableForDefinitions.map(
      ([, key]) => key,
    );
    const applicableFor =
      allowedApplicableForKeys.length > 0
        ? normalizeConfiguredSelection(
            input.applicableFor,
            allowedApplicableForKeys,
            true,
          )
        : Array.from(
            new Set(
              (input.applicableFor ?? [])
                .map((item) => item.trim())
                .filter(Boolean),
            ),
          );
    if (
      allowedApplicableForKeys.length > 0 &&
      (input.applicableFor?.length ?? 0) !== applicableFor.length
    ) {
      return {
        success: false,
        error:
          "Selected applicable-for values are invalid for this application.",
      };
    }

    const createdRoleRecord: any = await prisma.$transaction(async (tx) => {
      const created: any = await tx.role.create({
        data: {
          id: roleId,
          name,
          description: input.description?.trim() || null,
          ...(columnSupport.role ? { scopeFor, scopeLevel } : {}),
          acquisitionType: storedPolicy.acquisitionType,
          approvalPolicy: storedPolicy.approvalPolicy,
          appId: input.appId,
          applicableFor,
        } as any,
        select: columnSupport.role
          ? ({
              id: true,
              name: true,
              description: true,
              scopeFor: true,
              scopeLevel: true,
              acquisitionType: true,
              approvalPolicy: true,
              applicableFor: true,
            } as any)
          : ({
              id: true,
              name: true,
              description: true,
              acquisitionType: true,
              approvalPolicy: true,
              applicableFor: true,
            } as any),
      });

      const permissionIds = input.permissionIds ?? [];
      if (permissionIds.length > 0) {
        const selectionError = await validateRolePermissionSelection(
          tx,
          input.appId,
          permissionIds,
          { scopeFor, scopeLevel },
        );
        if (selectionError) throw new Error(selectionError);

        const caps = await tx.permission.findMany({
          where: {
            id: { in: permissionIds },
            appId: await resolvePermissionSourceId(input.appId, tx),
          },
          select: { id: true, name: true },
        });

        await syncRolePermissionMappings(
          tx,
          created.id,
          caps.map((cap) => cap.id),
        );
        await syncRolePermissionsDenormalized(tx, created.id);
      } else {
        await syncRolePermissionMappings(tx, created.id, []);
        await syncRolePermissionsDenormalized(tx, created.id);
      }

      return created;
    });

    // Dispatch webhook
    const fullRole = (await getAppRoles(input.appId).then(
      (roles) =>
        roles.find((r) => r.id === createdRoleRecord.id) ?? {
          ...createdRoleRecord,
          scopeFor: getRoleScopeFor(createdRoleRecord),
          scopeLevel: formatRoleScopeLevel(
            createdRoleRecord.scopeLevel,
            createdRoleRecord.acquisitionType,
            createdRoleRecord.approvalPolicy,
          ),
          acquisitionType: createdRoleRecord.acquisitionType ?? "assignment",
          approvalPolicy: createdRoleRecord.approvalPolicy ?? "none",
          applicableFor: normalizeApplicableFor(
            createdRoleRecord.applicableFor,
          ),
          permissions: [],
        },
    )) as AppRole;

    await dispatchRoleUpdateWebhook({
      appId: input.appId,
      eventType: "role.updated",
      role: {
        id: fullRole.id,
        name: fullRole.name,
        description: fullRole.description,
        scopeFor: fullRole.scopeFor,
        scopeLevel: fullRole.scopeLevel,
        acquisitionType: fullRole.acquisitionType,
        approvalPolicy: fullRole.approvalPolicy,
        applicableFor: fullRole.applicableFor,
        permissions: fullRole.permissions.map((p) => p.name),
      },
    });

    revalidatePath(`/connections/${input.appId}`);
    return { success: true, role: fullRole };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    await logError("database", error, `createAppRole:${input.appId}`);
    return { success: false, error: message || "Failed to create role." };
  }
}

export async function updateAppRolePermissions(input: {
  appId: string;
  roleId: string;
  permissionIds: string[];
}): Promise<{ success: boolean; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (
      input.appId === GLOBAL_AUTHZ_APP_ID &&
      isGlobalAuthzSystemRole(input.roleId)
    ) {
      return { success: false, error: "This system role cannot be modified." };
    }

    await prisma.$transaction(async (tx) => {
      const role = await loadManagedRoleRecord(tx, {
        roleId: input.roleId,
        appId: input.appId,
      });
      if (!role) throw new Error("Role not found.");

      if (input.permissionIds.length > 0) {
        const selectionError = await validateRolePermissionSelection(
          tx,
          input.appId,
          input.permissionIds,
          {
            scopeFor: getRoleScopeFor(role),
            scopeLevel: formatRoleScopeLevel(
              typeof role.scopeLevel === "string" ? role.scopeLevel : null,
              role.acquisitionType,
              role.approvalPolicy,
            ),
          },
        );
        if (selectionError) throw new Error(selectionError);

        const caps = await tx.permission.findMany({
          where: {
            id: { in: input.permissionIds },
            appId: await resolvePermissionSourceId(input.appId, tx),
          },
          select: { id: true, name: true },
        });

        await syncRolePermissionMappings(
          tx,
          input.roleId,
          caps.map((cap) => cap.id),
        );
        await syncRolePermissionsDenormalized(tx, input.roleId);
      } else {
        await syncRolePermissionMappings(tx, input.roleId, []);
        await syncRolePermissionsDenormalized(tx, input.roleId);
      }
    });

    const rolePayload = await getRolePayload(input.appId, input.roleId);
    if (rolePayload) {
      await dispatchRoleUpdateWebhook({
        appId: input.appId,
        eventType: "role.updated",
        role: rolePayload,
      });
    }

    revalidatePath(`/connections/${input.appId}`);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    await logError(
      "database",
      error,
      `updateAppRolePermissions:${input.appId}`,
    );
    return {
      success: false,
      error: message || "Failed to update role permissions.",
    };
  }
}

export async function updateAppRole(input: {
  appId: string;
  roleId: string;
  name?: string;
  description?: string;
  scopeFor?: string[];
  scopeLevel?: string;
  applicableFor?: string[];
  permissionIds: string[];
}): Promise<{ success: boolean; role?: AppRole; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (
      input.appId === GLOBAL_AUTHZ_APP_ID &&
      isGlobalAuthzSystemRole(input.roleId)
    ) {
      return { success: false, error: "This system role cannot be modified." };
    }
    const authzConfig = await getApplicationAuthzConfigForValidation(
      input.appId,
    );
    const allowedApplicableForKeys = authzConfig.applicableForDefinitions.map(
      ([, key]) => key,
    );
    const applicableFor =
      allowedApplicableForKeys.length > 0
        ? normalizeConfiguredSelection(
            input.applicableFor,
            allowedApplicableForKeys,
            true,
          )
        : Array.from(
            new Set(
              (input.applicableFor ?? [])
                .map((item) => item.trim())
                .filter(Boolean),
            ),
          );
    if (
      allowedApplicableForKeys.length > 0 &&
      (input.applicableFor?.length ?? 0) !== applicableFor.length
    ) {
      return {
        success: false,
        error:
          "Selected applicable-for values are invalid for this application.",
      };
    }

    await prisma.$transaction(async (tx) => {
      const columnSupport = await getAuthzScopePolicyColumnSupport();
      const role = await loadManagedRoleRecord(tx, {
        roleId: input.roleId,
        appId: input.appId,
      });
      if (!role) throw new Error("Role not found.");
      const currentScopeFor = validateRoleScopeForInput(getRoleScopeFor(role));
      const currentScopeLevel = formatRoleScopeLevel(
        typeof role.scopeLevel === "string" ? role.scopeLevel : null,
        role.acquisitionType,
        role.approvalPolicy,
      );
      const nextScopeFor =
        Array.isArray(input.scopeFor) && input.scopeFor.length > 0
          ? validateRoleScopeForInput(input.scopeFor)
          : currentScopeFor;
      const nextScopeLevel =
        typeof input.scopeLevel === "string" &&
        input.scopeLevel.trim().length > 0
          ? validateRoleScopeLevelInput(input.scopeLevel)
          : currentScopeLevel;
      if (typeof input.name === "string" && input.name.trim() !== role.name) {
        throw new Error("Role title cannot be changed after creation.");
      }

      if (input.permissionIds.length > 0) {
        const selectionError = await validateRolePermissionSelection(
          tx,
          input.appId,
          input.permissionIds,
          {
            scopeFor: nextScopeFor,
            scopeLevel: nextScopeLevel,
          },
        );
        if (selectionError) throw new Error(selectionError);
      }

      const storedPolicy = getStoredPolicyForScopeLevel(nextScopeLevel);

      await tx.role.update({
        where: { id: input.roleId },
        data: {
          description: input.description?.trim() || null,
          ...(columnSupport.role
            ? { scopeFor: nextScopeFor, scopeLevel: nextScopeLevel }
            : {}),
          acquisitionType: storedPolicy.acquisitionType,
          approvalPolicy: storedPolicy.approvalPolicy,
          applicableFor,
        } as any,
      });

      if (input.permissionIds.length > 0) {
        const caps = await tx.permission.findMany({
          where: {
            id: { in: input.permissionIds },
            appId: await resolvePermissionSourceId(input.appId, tx),
          },
          select: { id: true },
        });
        await syncRolePermissionMappings(
          tx,
          input.roleId,
          caps.map((cap) => cap.id),
        );
      } else {
        await syncRolePermissionMappings(tx, input.roleId, []);
      }

      await syncRolePermissionsDenormalized(tx, input.roleId);
    });

    const rolePayload = await getRolePayload(input.appId, input.roleId);
    if (rolePayload) {
      await dispatchRoleUpdateWebhook({
        appId: input.appId,
        eventType: "role.updated",
        role: rolePayload,
      });
    }

    const role = await getAppRoles(input.appId).then((roles) =>
      roles.find((item) => item.id === input.roleId),
    );
    revalidatePath(`/connections/${input.appId}`);
    return role ? { success: true, role } : { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    await logError("database", error, `updateAppRole:${input.appId}`);
    return { success: false, error: message || "Failed to update role." };
  }
}

export async function deleteAppRole(input: {
  appId: string;
  roleId: string;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (
      input.appId === GLOBAL_AUTHZ_APP_ID &&
      isGlobalAuthzSystemRole(input.roleId)
    ) {
      return { success: false, error: "This system role cannot be deleted." };
    }

    const rolePayload = await getRolePayload(input.appId, input.roleId);
    const deletionCheck = await prisma.$transaction(async (tx) => {
      const role = await tx.role.findFirst({
        where: { id: input.roleId, appId: input.appId },
        select: { id: true, name: true },
      });
      if (!role) {
        return { canDelete: false as const, error: "Role not found." };
      }

      const [defaultRoleCount, connectionCount, accessCount] =
        await Promise.all([
          tx.application.count({ where: { defaultRoleId: input.roleId } }),
          tx.connection.count({ where: { id: "__none__" } }),
          tx.accessConnection.count({ where: { roleId: input.roleId } }),
        ]);

      if (defaultRoleCount > 0) {
        return {
          canDelete: false as const,
          error:
            "This role is the default role for one or more applications. Clear it as the default role first.",
        };
      }

      const totalAssignments = connectionCount + accessCount;
      if (totalAssignments > 0) {
        const blockers = [
          connectionCount > 0
            ? `${connectionCount} connection assignment${connectionCount === 1 ? "" : "s"}`
            : null,
          accessCount > 0
            ? `${accessCount} access row${accessCount === 1 ? "" : "s"}`
            : null,
        ].filter((value): value is string => Boolean(value));

        return {
          canDelete: false as const,
          error: `This role is still referenced by ${blockers.join(", ")}. Remove those references first.`,
        };
      }

      await tx.role.delete({ where: { id: input.roleId } });
      return { canDelete: true as const };
    });

    if (!deletionCheck.canDelete) {
      return { success: false, error: deletionCheck.error };
    }

    if (rolePayload) {
      await dispatchRoleUpdateWebhook({
        appId: input.appId,
        eventType: "role.deleted",
        role: rolePayload,
      });
    }

    revalidatePath(`/connections/${input.appId}`);
    return { success: true };
  } catch (error) {
    await logError("database", error, `deleteAppRole:${input.appId}`);
    return { success: false, error: "Failed to delete role." };
  }
}

export async function setAppDefaultRole(input: {
  appId: string;
  roleId: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await assertCanManageAuthz(input.appId);
  if ("error" in auth) return { success: false, error: auth.error };

  try {
    if (input.roleId) {
      const role = await prisma.role.findFirst({
        where: { id: input.roleId, appId: input.appId },
        select: { id: true },
      });
      if (!role)
        return {
          success: false,
          error: "Role does not belong to this application.",
        };
    }

    await prisma.application.update({
      where: { id: input.appId },
      data: { defaultRoleId: input.roleId ?? null },
    });

    revalidateApplicationRoleRoutes(input.appId, input.roleId ?? undefined);
    revalidateApplicationConfigRoutes(input.appId);
    return { success: true };
  } catch (error) {
    await logError("database", error, `setAppDefaultRole:${input.appId}`);
    return { success: false, error: "Failed to set default role." };
  }
}

// ---------------------------------------------------------------------------
// Push all roles + permissions to the registered webhook
// ---------------------------------------------------------------------------

export async function pushAuthzToWebhook(appId: string): Promise<{
  success: boolean;
  pushed: number;
  error?: string;
}> {
  const auth = await assertCanManageAuthz(appId);
  if ("error" in auth) return { success: false, pushed: 0, error: auth.error };

  try {
    const roles = await prisma.role.findMany({
      where: { appId, pushed: false },
      select: {
        id: true,
        name: true,
      },
    });

    if (roles.length === 0) {
      return { success: true, pushed: 0 };
    }

    const roleIds = roles.map((role) => role.id);
    const roleMaps = await prisma.rolePermission.findMany({
      where: {
        roleId: { in: roleIds },
      },
      select: {
        roleId: true,
        permissionId: true,
        permission: {
          select: {
            name: true,
          },
        },
      },
    });

    // Push each role-permission mapping as an insert
    for (const map of roleMaps) {
      const role = roles.find((candidate) => candidate.id === map.roleId);
      if (!role) continue;

      await dispatchAuthzWebhook(appId, {
        table: "role_permissions",
        operation: "insert",
        data: {
          roleId: map.roleId,
          permissionId: map.permissionId,
          denormalizedPermission: map.permissionId ? [map.permissionId] : [],
          roleName: role.name ?? null,
        },
      });
    }

    await prisma.role.updateMany({
      where: { id: { in: roleIds } },
      data: { pushed: true },
    });

    return { success: true, pushed: roleMaps.length };
  } catch (error) {
    await logError("webhook", error, `pushAuthzToWebhook:${appId}`);
    return { success: false, pushed: 0, error: "Failed to push data." };
  }
}

// ---------------------------------------------------------------------------
// Clear push status (roles + app access grants)
// ---------------------------------------------------------------------------

export async function clearAuthzPushStatus(appId: string): Promise<{
  success: boolean;
  cleared: { roles: number; access: number };
  error?: string;
}> {
  const auth = await assertCanResetAuthzPush(appId);
  if ("error" in auth)
    return {
      success: false,
      cleared: { roles: 0, access: 0 },
      error: auth.error,
    };

  try {
    const [rolesResult] = await prisma.$transaction([
      prisma.role.updateMany({ where: { appId }, data: { pushed: false } }),
    ]);

    revalidateApplicationRoleRoutes(appId);
    revalidatePath(`/connections/${appId}`);

    return { success: true, cleared: { roles: rolesResult.count, access: 0 } };
  } catch (error) {
    await logError("database", error, `clearAuthzPushStatus:${appId}`);
    return {
      success: false,
      cleared: { roles: 0, access: 0 },
      error: "Failed to clear push status.",
    };
  }
}

export async function getAppPermissionSourceSettings(appId: string) {
  const auth = await assertCanViewAuthz(appId);
  if ("error" in auth) return null;
  const app = await prisma.application.findUnique({
    where: { id: appId },
    select: {
      usePermissionFrom: true,
      permissionSource: { select: { id: true, name: true } },
    },
  });
  if (!app) return null;
  const candidates = await prisma.application.findMany({
    where: { id: { not: appId }, usePermissionFrom: null },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  if (candidates.length === 0) return { ...app, applications: [] };
  const [isRootViewer, isRootManager, personalAccountId] = await Promise.all([
    hasRootApplicationPermission(ROOT_APPLICATION_ROLES_VIEW_PERMISSION),
    hasRootApplicationPermission(ROOT_APPLICATION_ROLES_MANAGE_PERMISSION),
    getPersonalAccountId(),
  ]);
  if (isRootViewer && isRootManager)
    return { ...app, applications: candidates };

  const audiences = [
    personalAccountId === auth.accountId ? "public" : "managed",
  ] as const;
  const viewPermissions = getApplicationPermissionNames(
    ["roles.view", "roles.manage", "roles.resetPush"],
    audiences,
  );
  const managePermissions = getApplicationPermissionNames(
    ["roles.manage"],
    audiences,
  );
  const grants = await prisma.accessApplication.findMany({
    where: {
      member: { individualProfile: { accountId: auth.accountId } },
      applicationId: { in: candidates.map((candidate) => candidate.id) },
    },
    select: { applicationId: true, role: true },
  });
  const viewable = new Set<string>();
  const manageable = new Set<string>();
  for (const grant of grants) {
    const names = applicationRolePermissions(grant.role);
    if (viewPermissions.some((name) => names.includes(name)))
      viewable.add(grant.applicationId);
    if (managePermissions.some((name) => names.includes(name)))
      manageable.add(grant.applicationId);
  }
  return {
    ...app,
    applications: candidates.filter(
      (candidate) =>
        (isRootViewer || viewable.has(candidate.id)) &&
        (isRootManager || manageable.has(candidate.id)),
    ),
  };
}

export async function updateAppPermissionSource(
  appId: string,
  sourceId: string | null,
) {
  const auth = await assertCanManageAuthz(appId, true);
  if ("error" in auth) return { success: false, error: auth.error };
  if (sourceId === appId)
    return {
      success: false,
      error: "An application cannot use itself as a permission source.",
    };
  if (sourceId && "error" in (await assertCanManageAuthz(sourceId, true))) {
    return {
      success: false,
      error:
        "You must be allowed to manage permissions in the source application.",
    };
  }
  try {
    await prisma.$transaction(
      async (tx) => {
        const app = await tx.application.findUniqueOrThrow({
          where: { id: appId },
        });
        if (sourceId) {
          const source = await tx.application.findUniqueOrThrow({
            where: { id: sourceId },
          });
          if (source.usePermissionFrom)
            throw new Error(
              "Choose an application that defines its own permissions.",
            );
        }
        if (app.usePermissionFrom === sourceId) return;
        if (
          await tx.application.count({ where: { usePermissionFrom: appId } })
        ) {
          throw new Error(
            "Other applications use these permissions. Disconnect them before changing this source.",
          );
        }
        const definitions = await tx.permission.findMany({
          where: { appId: sourceId ?? appId },
          select: { id: true, name: true },
        });
        const byName = new Map(definitions.map((item) => [item.name, item.id]));
        const roles = await tx.role.findMany({
          where: { appId },
          select: {
            id: true,
            permissions: true,
            permissionMappings: {
              select: { permission: { select: { name: true } } },
            },
          },
        });
        await tx.application.update({
          where: { id: appId },
          data: { usePermissionFrom: sourceId },
        });
        for (const role of roles) {
          const names = Array.from(
            new Set([
              ...role.permissionMappings.map(
                (mapping) => mapping.permission.name,
              ),
              ...(Array.isArray(role.permissions)
                ? role.permissions.filter(
                    (name): name is string => typeof name === "string",
                  )
                : []),
            ]),
          );
          const missing = names.filter((name) => !byName.has(name));
          if (missing.length)
            throw new Error(
              `The selected permission set is missing permissions used by existing roles: ${missing.join(", ")}.`,
            );
          const ids = names.map((name) => byName.get(name)!);
          const record = await loadManagedRoleRecord(tx, {
            roleId: role.id,
            appId,
          });
          if (!record) throw new Error("Role not found.");
          const selectionError = await validateRolePermissionSelection(
            tx,
            appId,
            ids,
            {
              scopeFor: getRoleScopeFor(record),
              scopeLevel: formatRoleScopeLevel(
                typeof record.scopeLevel === "string"
                  ? record.scopeLevel
                  : null,
                record.acquisitionType,
                record.approvalPolicy,
              ),
            },
          );
          if (selectionError) throw new Error(selectionError);
          await syncRolePermissionMappings(tx, role.id, ids);
          await syncRolePermissionsDenormalized(tx, role.id);
          await tx.role.update({
            where: { id: role.id },
            data: { pushed: false },
          });
        }
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePath(`/application/${appId}`, "layout");
    return { success: true };
  } catch (error) {
    await logError("database", error, `updateAppPermissionSource:${appId}`);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not update permission source.",
    };
  }
}
