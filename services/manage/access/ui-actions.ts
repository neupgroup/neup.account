'use server';

import { permission } from '@neup/logica/permission';
import prisma from '@neup/core/database/prisma';
import { Prisma } from '@neup/core/database/prisma';
import { checkPermissions, getUserProfile } from '@/services/user';
import { getPersonalAccountId, getActiveAccountId } from '@/services/account/verify';
import { logError } from '@/services/error-logger';
import { BRAND_OWNER_ROLE_ID } from '@/inapp/permissions/brand-roles';
import { resolveNeupAccountPermissionCandidates } from '@/inapp/permissions/permission-catalog';
import { roleMatchesAccountTypeScopePolicy, roleMatchesAssignmentModesPolicy } from '@/services/applications/authz-scope-policy';
import {
  ACCESS_TEAM_ADD_PERMISSIONS,
  ACCESS_TEAM_REMOVE_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getGroupIdForAccount } from '@/services/group-lookup';

const servicePermissions = [
  permission('access.team.add.self', 'for_individual', 'service'),
  permission('access.team.remove.self', 'for_individual', 'service'),
];

function hasAllContextPermissions(
  grantedPermissions: readonly string[],
  requiredPermissions: readonly string[],
): boolean {
  const granted = new Set(grantedPermissions);

  return requiredPermissions.every((requiredPermission) => {
    const candidates = new Set([
      ...resolveNeupAccountPermissionCandidates(requiredPermission, 'managed'),
      ...resolveNeupAccountPermissionCandidates(requiredPermission, 'selfOrRoot'),
    ]);

    return Array.from(candidates).some((candidate) => granted.has(candidate));
  });
}

/**
 * ::neup.documentation::manage-access-actions-module
 * ::title Asset Access Actions
 *
 * Server actions for resolving members, listing assets, and assigning or inviting asset members from the access UI.
 *
 * ::public
 *
 * This module powers asset-member lookup, selectable-asset discovery, and the direct assign/invite actions used by manage access components. Direct account actions resolve `selectedProfile` before reading or mutating access.
 *
 * ::public end
 *
 * ::private
 *
 * The implementation enforces account-type restrictions, assignment-mode compatibility, and role/permission rules before mutating asset access.
 *
 * ::private end
 *
 * ::end
 */
export type ResolvedAccount = {
  accountId: string;
  displayName: string;
};

export type DirectMemberNeupIdSuggestion = {
  accountId: string;
  neupId: string;
  displayName: string;
  image?: string;
};

/** Returns the five closest individual-account NeupID matches for the typed fragment. */
export async function suggestDirectMemberNeupIds(query: string): Promise<DirectMemberNeupIdSuggestion[]> {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 3) return [];

  try {
    const matches = await prisma.neupId.findMany({
      where: {
        id: { contains: normalized, mode: 'insensitive' },
        account: { accountType: 'individual' },
      },
      select: {
        id: true,
        account: {
          select: {
            id: true,
            displayName: true,
            displayImage: true,
            individualProfile: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    const closestMatches = matches
      .sort((left, right) => {
        const leftId = left.id.toLowerCase();
        const rightId = right.id.toLowerCase();
        const leftStartsWithQuery = leftId.startsWith(normalized);
        const rightStartsWithQuery = rightId.startsWith(normalized);
        if (leftStartsWithQuery !== rightStartsWithQuery) return leftStartsWithQuery ? -1 : 1;

        const leftIndex = leftId.indexOf(normalized);
        const rightIndex = rightId.indexOf(normalized);
        if (leftIndex !== rightIndex) return leftIndex - rightIndex;
        return leftId.length - rightId.length || leftId.localeCompare(rightId);
      })
      .slice(0, 5);

    return closestMatches.map((match) => ({
      accountId: match.account.id,
      neupId: match.id,
      displayName: match.account.displayName ||
        [match.account.individualProfile?.firstName, match.account.individualProfile?.lastName].filter(Boolean).join(' ') ||
        match.id,
      image: match.account.displayImage ?? undefined,
    }));
  } catch (error) {
    await logError('database', error, `suggestDirectMemberNeupIds:${normalized}`);
    return [];
  }
}

export async function resolveNeupId(
  neupId: string,
): Promise<{ success: true; account: ResolvedAccount } | { success: false; error: string }> {
  /**
   * ::neup.documentation::manage-access-actions-resolve-neup-id
   * ::function resolveNeupId(neupId)
   *
   * Resolves a NeupID to an inviteable individual account.
   *
   * ::public
   *
   * Only individual accounts are considered valid targets for the asset invitation flow.
   *
   * ::public end
   *
   * ::private
   *
   * The helper lowercases the NeupID before lookup and returns a fallback display label when profile data is incomplete.
   *
   * ::private end
   *
   * ::end
   */
  const normalized = neupId.trim().toLowerCase();
  if (!normalized || normalized.length < 3) {
    return { success: false, error: 'NeupID must be at least 3 characters.' };
  }

  const record = await prisma.neupId.findUnique({
    where: { id: normalized },
    select: {
      accountId: true,
      account: { select: { accountType: true } },
    },
  });

  if (!record) {
    return { success: false, error: 'No account found with that NeupID.' };
  }
  if (record.account.accountType !== 'individual') {
    return { success: false, error: 'Only individual accounts can be invited to a team.' };
  }

  const profile = await getUserProfile(record.accountId);
  const displayName =
    profile?.nameDisplay ||
    (profile?.nameFirst || profile?.nameLast
      ? `${profile.nameFirst ?? ''} ${profile.nameLast ?? ''}`.trim()
      : null) ||
    normalized;

  return {
    success: true,
    account: { accountId: record.accountId, displayName },
  };
}

// ── Selectable asset types ────────────────────────────────────────────────────

export type SelectableAsset = {
  /** The ID that goes into asset.assetId */
  assetId: string;
  /** Human-readable name */
  name: string;
  /** The assetType string stored in asset.access_type */
  assetType: string;
  /** Optional secondary label */
  subtitle?: string;
};

/**
 * Returns all brand accounts the personal user owns.
 */
async function getBrandAssets(): Promise<SelectableAsset[]> {
  try {
    const personalAccountId = await getPersonalAccountId();
    if (!personalAccountId) return [];

    const grants = await prisma.access.findMany({
      where: {
        memberAccountId: personalAccountId,
        roleId: BRAND_OWNER_ROLE_ID,
        status: 'active',
        role: { appId: 'neup.account' },
      },
      select: { parentAccountId: true },
    });

    const ids = grants
      .map((g) => g.parentAccountId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (ids.length === 0) return [];

    const accounts = await prisma.account.findMany({
      where: { id: { in: ids }, accountType: 'brand' },
      select: { id: true, displayName: true },
    });

    return accounts.map((a) => ({
      assetId: a.id,
      name: a.displayName || 'Unnamed Brand',
      assetType: 'brand_account',
    }));
  } catch (error) {
    await logError('database', error, 'getBrandAssets');
    return [];
  }
}

/**
 * Returns all subbrand accounts under the currently active brand account.
 */
async function getSubbrandAssets(): Promise<SelectableAsset[]> {
  try {
    const activeAccountId = await getActiveAccountId();
    if (!activeAccountId) return [];

    const memberships = await prisma.member.findMany({
      where: {
        parentAccountId: activeAccountId,
        status: 'active',
        account: {
        accountType: { in: ['branch', 'subbrand'] },
        },
      },
      select: {
        account: {
          select: {
            id: true,
            displayName: true,
            neupIds: { where: { isPrimary: true }, select: { id: true } },
          },
        },
      },
    });

    return memberships.map(({ account }) => ({
      assetId: account.id,
      name: account.displayName || 'Unnamed Subbrand',
      assetType: 'subbrand_account',
      subtitle: account.neupIds[0]?.id,
    }));
  } catch (error) {
    await logError('database', error, 'getSubbrandAssets');
    return [];
  }
}

/**
 * Returns all applications the active account owns.
 */
async function getApplicationAssets(): Promise<SelectableAsset[]> {
  try {
    const accountId = await getActiveAccountId();
    if (!accountId) return [];

    const grants = await prisma.applicationAccess.findMany({
      where: {
        roleId: 'application.owner',
        member: { accountId },
      },
      select: {
        applicationId: true,
      },
    });

    const appIds = Array.from(
      new Set(
        grants
          .map((g) => g.applicationId),
      ),
    );

    if (appIds.length === 0) return [];

    const apps = await prisma.application.findMany({
      where: { id: { in: appIds } },
      select: { id: true, name: true, status: true },
    });

    return apps.map((app) => ({
        assetId: app.id,
        name: app.name,
        assetType: 'application',
        subtitle: app.status ?? undefined,
      }));
  } catch (error) {
    await logError('database', error, 'getApplicationAssets');
    return [];
  }
}

export type AssetType = 'brand_account' | 'subbrand_account' | 'application';

export async function getSelectableAssets(
  type: AssetType,
  excludeAssetIds?: string[],
): Promise<SelectableAsset[]> {
  /**
   * ::neup.documentation::manage-access-actions-get-selectable-assets
   * ::function getSelectableAssets(type, excludeAssetIds)
   *
   * Returns the assets the current account may select for assignment flows.
   *
   * ::public
   *
   * Supported asset types currently include brand accounts, subbrand accounts, and owned applications.
   *
   * ::public end
   *
   * ::private
   *
   * Excluded asset IDs are filtered after the asset-type-specific source query is resolved.
   *
   * ::private end
   *
   * ::end
   */
  let assets: SelectableAsset[];
  switch (type) {
    case 'brand_account':
      assets = await getBrandAssets();
      break;
    case 'subbrand_account':
      assets = await getSubbrandAssets();
      break;
    case 'application':
      assets = await getApplicationAssets();
      break;
  }

  if (excludeAssetIds && excludeAssetIds.length > 0) {
    const excluded = new Set(excludeAssetIds);
    return assets.filter((a) => !excluded.has(a.assetId));
  }

  return assets;
}

// ── Member removal & invitation cancellation ──────────────────────────────────

import { revalidatePath } from 'next/cache';
import { logActivity } from '@/services/log-actions';
import { ensureAccessAsset, ensureAccessGrant, ensureAccessMember, extractRolePermissionNames } from '@/services/access-model';

const DIRECT_CUSTOM_ROLE_PREFIX = 'account.access.';

/** Adds the signed-in individual's account to its own asset group for later delegation. */
export async function addOwnAccountAsAsset(selectedAccountId: string): Promise<{ success: boolean; error?: string }> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId || authenticatedAccountId !== selectedAccountId) {
    return { success: false, error: 'Only the signed-in account can add itself as an asset.' };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({
        where: { id: authenticatedAccountId },
        select: { accountType: true },
      });
      if (account?.accountType !== 'individual') {
        throw new Error('Only an individual account can add itself as an asset.');
      }

      await ensureAccessMember(tx, {
        parentAccountId: authenticatedAccountId,
        childAccountId: authenticatedAccountId,
        role: 'self',
      });
      await ensureAccessAsset(tx, {
        parentAccountId: authenticatedAccountId,
        childAccountId: authenticatedAccountId,
      });
    });

    await logActivity(authenticatedAccountId, 'Added own account as an asset', 'Success');
    revalidatePath('/access/assetAccounts');
    revalidatePath('/access/memberTeam');
    return { success: true };
  } catch (error) {
    await logError('database', error, `addOwnAccountAsAsset:${authenticatedAccountId}`);
    return { success: false, error: error instanceof Error ? error.message : 'Could not add your account as an asset.' };
  }
}

function normalizeStringList(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

async function rolePermissionNames(roleIds: string[]): Promise<Map<string, string[]>> {
  if (roleIds.length === 0) return new Map();

  const mappings = await prisma.rolePermission.findMany({
    where: { roleId: { in: roleIds } },
    select: {
      roleId: true,
      permission: { select: { name: true } },
    },
  });

  const byRole = new Map<string, string[]>();
  for (const mapping of mappings) {
    const current = byRole.get(mapping.roleId) ?? [];
    current.push(mapping.permission.name);
    byRole.set(mapping.roleId, current);
  }

  return byRole;
}

export type DirectAccessAssignableRole = {
  id: string;
  name: string;
  description?: string;
};

export type ApplicationAccessAssignableRole = {
  id: string;
  name: string;
  description?: string;
};

export type ApplicationAssignmentPolicy = {
  actorAccountId: string | null;
  actorRole: 'owner' | 'manager' | null;
};

/** Resolves the active owner or manager who may assign roles for one group application. */
export async function getApplicationAssignmentPolicy(
  selectedAccountId: string | null | undefined,
  applicationId: string,
): Promise<ApplicationAssignmentPolicy> {
  const actorAccountId = await getPersonalAccountId();
  if (!actorAccountId || !selectedAccountId) return { actorAccountId: null, actorRole: null };

  const isManagingOwnGroup = actorAccountId === selectedAccountId;

  const groupId = await getGroupIdForAccount(selectedAccountId);
  const group = groupId ? await prisma.group.findUnique({ where: { id: groupId }, select: { id: true, type: true } }) : null;
  if (!group) return { actorAccountId, actorRole: null };

  const application = await prisma.application.findFirst({
    where: { id: applicationId, groupId: group.id },
    select: { id: true },
  });
  if (!application) return { actorAccountId, actorRole: null };

  if (isManagingOwnGroup) return { actorAccountId, actorRole: 'owner' };

  const membership = await prisma.member.findFirst({
    where: {
      parentAccountId: group.id,
      accountId: actorAccountId,
      status: 'active',
      role: { in: ['owner', 'manager'] },
    },
    select: { role: true },
  });

  return {
    actorAccountId,
    actorRole: membership?.role === 'owner' || membership?.role === 'manager' ? membership.role : null,
  };
}

/** Lists assignable roles defined by one application under the selected group. */
export async function getApplicationAccessAssignmentOptions(
  selectedAccountId: string | null | undefined,
  applicationId: string,
): Promise<{ roles: ApplicationAccessAssignableRole[] }> {
  const policy = await getApplicationAssignmentPolicy(selectedAccountId, applicationId);
  if (!policy.actorRole || !selectedAccountId) return { roles: [] };
  const groupId = await getGroupIdForAccount(selectedAccountId);
  if (!groupId) return { roles: [] };
  const application = await prisma.application.findFirst({
    where: { id: applicationId, groupId },
    select: { id: true },
  });
  if (!application) return { roles: [] };

  const roles = await prisma.role.findMany({
    where: { appId: application.id },
    select: { id: true, name: true, description: true },
    orderBy: [{ name: 'asc' }],
  });

  return {
    roles: roles.map((role) => ({ id: role.id, name: role.name, description: role.description ?? undefined })),
  };
}

/** Replaces application-role assignments for active group members. */
export async function updateApplicationMemberAccess(input: {
  applicationId: string;
  assignments: Array<{ memberAccountId: string; roleIds: string[] }>;
  selectedAccountId?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const policy = await getApplicationAssignmentPolicy(input.selectedAccountId, input.applicationId);
  if (!policy.actorRole || !policy.actorAccountId || !input.selectedAccountId) return { success: false, error: 'Only this group’s owner or manager can assign application roles.' };

  const assignments = input.assignments.map((assignment) => ({
    memberAccountId: assignment.memberAccountId,
    roleIds: Array.from(new Set(assignment.roleIds)),
  }));
  const memberAccountIds = Array.from(new Set(assignments.map((assignment) => assignment.memberAccountId)));
  const roleIds = Array.from(new Set(assignments.flatMap((assignment) => assignment.roleIds)));
  if (memberAccountIds.length === 0) return { success: false, error: 'No active group members were provided.' };

  try {
    const parentGroupId = await getGroupIdForAccount(input.selectedAccountId);
    if (!parentGroupId) return { success: false, error: 'Group not found.' };

    const application = await prisma.application.findFirst({
      where: { id: input.applicationId, groupId: parentGroupId },
      select: { id: true },
    });
    if (!application) return { success: false, error: 'Application not found for this group.' };

    const [members, roles] = await Promise.all([
      prisma.member.findMany({
        where: {
          parentAccountId: parentGroupId,
          accountId: { in: memberAccountIds },
          status: 'active',
        },
        select: { id: true, accountId: true },
      }),
      prisma.role.findMany({
        where: { id: { in: roleIds }, appId: application.id },
        select: { id: true },
      }),
    ]);
    if (members.length !== memberAccountIds.length) return { success: false, error: 'One or more selected members are no longer active in this group.' };
    if (roles.length !== roleIds.length) return { success: false, error: 'One or more selected roles do not belong to this application.' };

    const membersByAccountId = new Map(members.map((member) => [member.accountId, member]));
    const targetMemberships = await prisma.member.findMany({
      where: {
        parentAccountId: parentGroupId,
        accountId: { in: memberAccountIds },
        status: 'active',
      },
      select: { accountId: true, role: true },
    });
    const canAssignTarget = (target: (typeof targetMemberships)[number]) => {
      if (target.accountId === policy.actorAccountId) return true;
      if (policy.actorRole === 'owner') return ['manager', 'assistant', 'dependent'].includes(target.role);
      return ['assistant', 'dependent'].includes(target.role);
    };
    if (targetMemberships.length !== memberAccountIds.length || targetMemberships.some((target) => !canAssignTarget(target))) {
      return { success: false, error: 'Your group role does not allow assigning application access to one or more selected members.' };
    }

    await prisma.$transaction(async (tx) => {
      for (const assignment of assignments) {
        const member = membersByAccountId.get(assignment.memberAccountId);
        if (!member) continue;
        await tx.applicationAccess.deleteMany({
          where: {
            applicationId: application.id,
            parentId: parentGroup.id,
            memberId: member.id,
          },
        });
        if (assignment.roleIds.length > 0) {
          await tx.applicationAccess.createMany({
            data: assignment.roleIds.map((roleId) => ({
              applicationId: application.id,
              parentId: parentGroup.id,
              memberId: member.id,
              roleId,
            })),
            skipDuplicates: true,
          });
        }
      }
    });

    await logActivity(
      input.selectedAccountId,
      `Updated application access for ${application.id}: [${memberAccountIds.join(', ')}]`,
      'Success',
    );
    revalidatePath('/access/assetApplications');
    revalidatePath('/access/assignment');
    return { success: true };
  } catch (error) {
    await logError('database', error, `updateApplicationMemberAccess:${input.applicationId}`);
    return { success: false, error: 'Failed to update application access.' };
  }
}

/** Checks whether the signed-in account can invite assistant members to the selected account. */
export async function canManageDirectTeamMembers(selectedAccountId?: string | null, _workingProfile?: string | null): Promise<boolean> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId || !selectedAccountId) return false;

  const targetAccount = await prisma.account.findUnique({ where: { id: selectedAccountId }, select: { accountType: true } });
  if (!targetAccount) return false;
  if (targetAccount.accountType === 'individual' && authenticatedAccountId === selectedAccountId) return true;

  const membership = await prisma.member.findFirst({
    where: { parentAccountId: selectedAccountId, accountId: authenticatedAccountId, status: 'active' },
    select: { role: true },
  });
  if (!membership) return false;
  if (targetAccount.accountType === 'individual') return membership.role === 'manager';
  if (targetAccount.accountType === 'brand') return membership.role === 'owner' || membership.role === 'manager';
  if (targetAccount.accountType === 'dependent') return membership.role === 'guardian' || membership.role === 'manager';
  return false;
}

type RawDirectAssignableRoleRow = {
  id: string;
  name: string;
  description: string | null;
  scopeForText: string | null;
  scopeLevelText: string | null;
  permissionsText: string | null;
};

function parseStoredJsonText(value: string | null | undefined): Prisma.JsonValue | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed) as Prisma.JsonValue;
  } catch {
    return trimmed;
  }
}

function isInvalidStoredJsonReadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;

  return error.message.includes('is not valid JSON')
    || error.message.includes('Unexpected token');
}

async function loadAuthzRolesWithMalformedJsonFallback(input: {
  roleIds?: string[];
  allowedRoleIds?: Set<string> | null;
}): Promise<Array<{
  id: string;
  name: string;
  description: string | null;
  scopeFor: Prisma.JsonValue | null;
  scopeLevel: Prisma.JsonValue | null;
  permissions: Prisma.JsonValue | null;
}>> {
  const filters: Prisma.Sql[] = [
    Prisma.sql`r."app_id" = 'neup.account'`,
    Prisma.sql`r."name" NOT LIKE ${`${DIRECT_CUSTOM_ROLE_PREFIX}%`}`,
  ];

  if (input.roleIds && input.roleIds.length > 0) {
    filters.push(Prisma.sql`r."id" IN (${Prisma.join(input.roleIds)})`);
  }

  if (input.allowedRoleIds) {
    const allowedIds = Array.from(input.allowedRoleIds);
    if (allowedIds.length === 0) {
      return [];
    }
    filters.push(Prisma.sql`r."id" IN (${Prisma.join(allowedIds)})`);
  }

  const rows = await prisma.$queryRaw<RawDirectAssignableRoleRow[]>(Prisma.sql`
    SELECT
      r."id",
      r."name",
      r."description",
      r."scope_for"::text AS "scopeForText",
      r."scope_level"::text AS "scopeLevelText",
      r."permissions"::text AS "permissionsText"
    FROM "roles" r
    WHERE ${Prisma.join(filters, ' AND ')}
    ORDER BY r."name" ASC
  `);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    scopeFor: parseStoredJsonText(row.scopeForText),
    scopeLevel: parseStoredJsonText(row.scopeLevelText),
    permissions: parseStoredJsonText(row.permissionsText),
  }));
}

async function loadDirectAccessAssignableRolesWithMalformedJsonFallback(input: {
  allowedRoleIds: Set<string> | null;
}): Promise<Array<{
  id: string;
  name: string;
  description: string | null;
  scopeFor: Prisma.JsonValue | null;
  scopeLevel: Prisma.JsonValue | null;
  permissions: Prisma.JsonValue | null;
}>> {
  return loadAuthzRolesWithMalformedJsonFallback({
    allowedRoleIds: input.allowedRoleIds,
  });
}

export async function getDirectAccessAssignmentOptions(selectedAccountId?: string | null): Promise<{
  roles: DirectAccessAssignableRole[];
}> {
  const accessContext = await resolveAccessProfileContext({
    selectedProfile: selectedAccountId,
    requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS,
  });
  if (!accessContext) return { roles: [] };

  const accountId = accessContext.selectedProfile;

  try {
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { accountType: true },
    });
    if (!account) return { roles: [] };

    const roles = await (async () => {
      try {
        return await prisma.role.findMany({
          where: {
            appId: 'neup.account',
            name: { not: { startsWith: DIRECT_CUSTOM_ROLE_PREFIX } },
          },
          select: { id: true, name: true, description: true, scopeFor: true, scopeLevel: true, permissions: true },
          orderBy: [{ name: 'asc' }],
        });
      } catch (error) {
        if (!isInvalidStoredJsonReadError(error)) throw error;
        return loadDirectAccessAssignableRolesWithMalformedJsonFallback({
          allowedRoleIds: null,
        });
      }
    })();

    const roleMapPermissions = await rolePermissionNames(roles.map((role) => role.id));
    const assignableRoles = [];
    for (const role of roles) {
      if (!roleMatchesAssignmentModesPolicy({
        accountType: account.accountType,
        scopeFor: role.scopeFor,
        scopeLevel: role.scopeLevel,
        modes: ['manageable'],
      })) {
        continue;
      }
      if (!roleMatchesAccountTypeScopePolicy({
        accountType: account.accountType,
        scopeFor: role.scopeFor,
        scopeLevel: role.scopeLevel,
        requiredScopeLevel: 'managable',
      })) {
        continue;
      }

      const permissionNames = Array.from(new Set([
        ...extractRolePermissionNames(role.permissions),
        ...(roleMapPermissions.get(role.id) ?? []),
      ]));
      if (!hasAllContextPermissions(accessContext.permissions, permissionNames)) {
        continue;
      }

      assignableRoles.push(role);
    }

    return {
      roles: assignableRoles.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description ?? undefined,
      })),
    };
  } catch (error) {
    await logError('database', error, 'getDirectAccessAssignmentOptions');
    return { roles: [] };
  }
}

/**
 * ::neup.documentation::update-direct-member-access
 * ::title Update Direct Member Access
 *
 * Replaces the direct-account role grants held by one invited or active member on the currently selected profile.
 *
 * ::public
 *
 * The action validates the selected roles against account type and caller permissions before replacing all direct grants for the member.
 *
 * ::public end
 *
 * ::private
 *
 * The action uses `scope_for` and `scope_level` to validate whether a role can be assigned to the selected account type.
 *
 * ::private end
 *
 * ::end
 */
export async function updateDirectMemberAccess(input: {
  memberAccountId: string;
  roleIds: string[];
  assetAccountId?: string;
  selectedAccountId?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const accessContext = await resolveAccessProfileContext({
    selectedProfile: input.selectedAccountId,
    requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS,
  });
  if (!accessContext) return { success: false, error: 'Permission denied.' };

  const accountId = accessContext.selectedProfile;
  if (input.memberAccountId === accountId) {
    return { success: false, error: 'The account owner cannot be changed through an access assignment.' };
  }

  const roleIds = normalizeStringList(input.roleIds);

  if (!input.memberAccountId) {
    return { success: false, error: 'Missing member account.' };
  }

  try {
    const [targetMember, activeMembership, selectedRoles, parentAccount, asset] = await Promise.all([
      prisma.account.findUnique({
        where: { id: input.memberAccountId },
        select: { id: true, accountType: true },
      }),
      prisma.member.findFirst({
        where: {
          parentAccountId: accountId,
          accountId: input.memberAccountId,
          status: 'active',
        },
        select: { id: true },
      }),
      roleIds.length > 0
        ? loadAuthzRolesWithMalformedJsonFallback({
            roleIds,
          })
        : Promise.resolve([]),
      prisma.account.findUnique({
        where: { id: accountId },
        select: { accountType: true },
      }),
      prisma.asset.findFirst({
        where: { parentAccountId: accountId, childAccountId: input.assetAccountId ?? accountId },
        select: { id: true },
      }),
    ]);

    if (!targetMember) return { success: false, error: 'Member account not found.' };
    if (targetMember.accountType !== 'individual') {
      return { success: false, error: 'Only individual accounts can be team members.' };
    }
    if (!activeMembership) {
      return { success: false, error: 'The invitation must be accepted before roles can be assigned.' };
    }
    if (!parentAccount) return { success: false, error: 'Selected account not found.' };
    if (input.assetAccountId && !asset) return { success: false, error: 'Account asset not found.' };
    if (selectedRoles.length !== roleIds.length) return { success: false, error: 'One or more roles are invalid.' };
    if (selectedRoles.some((role) => !roleMatchesAssignmentModesPolicy({
      accountType: parentAccount.accountType,
      scopeFor: role.scopeFor,
      scopeLevel: role.scopeLevel,
      modes: ['manageable'],
    }))) {
      return { success: false, error: 'One or more roles cannot be assigned for this account type.' };
    }
    if (selectedRoles.some((role) => !roleMatchesAccountTypeScopePolicy({
      accountType: parentAccount.accountType,
      scopeFor: role.scopeFor,
      scopeLevel: role.scopeLevel,
      requiredScopeLevel: 'managable',
    }))) {
      return { success: false, error: 'One or more roles do not match the required scope_for and scope_level for this account type.' };
    }

    const currentPermissionSet = new Set(accessContext.permissions);
    const requestedPermissionNames = new Set<string>();
    const roleMapPermissions = await rolePermissionNames(roleIds);
    for (const role of selectedRoles) {
      for (const permissionName of extractRolePermissionNames(role.permissions)) {
        requestedPermissionNames.add(permissionName);
      }
      for (const permissionName of roleMapPermissions.get(role.id) ?? []) {
        requestedPermissionNames.add(permissionName);
      }
    }

    const disallowed = Array.from(requestedPermissionNames).filter((permissionName) => {
      const candidates = new Set([
        ...resolveNeupAccountPermissionCandidates(permissionName, 'managed'),
        ...resolveNeupAccountPermissionCandidates(permissionName, 'selfOrRoot'),
      ]);
      return !Array.from(candidates).some((candidate) => currentPermissionSet.has(candidate));
    });
    if (disallowed.length > 0) {
      return { success: false, error: `You cannot grant permissions you do not hold: ${disallowed.join(', ')}` };
    }

    await prisma.$transaction(async (tx) => {
      if (asset) {
        const customAccessRows = await tx.access.findMany({
          where: {
            parentAccountId: accountId,
            memberAccountId: input.memberAccountId,
            assetId: asset.id,
            role: {
              name: { startsWith: DIRECT_CUSTOM_ROLE_PREFIX },
            },
          },
          select: { roleId: true },
        });
        const customRoleIds = Array.from(new Set(customAccessRows.map((row) => row.roleId)));

        await tx.access.deleteMany({
          where: {
            parentAccountId: accountId,
            memberAccountId: input.memberAccountId,
            assetId: asset.id,
          },
        });
        await tx.accessAccount.deleteMany({
          where: {
            parentId: accountId,
            memberAccountId: input.memberAccountId,
            assetId: asset.id,
          },
        });

        if (customRoleIds.length > 0) {
          await tx.rolePermission.deleteMany({
            where: { roleId: { in: customRoleIds } },
          });
          await tx.role.deleteMany({
            where: {
              id: { in: customRoleIds },
              accessRows: { none: {} },
            },
          });
        }
      }

      for (const roleId of roleIds) {
        await ensureAccessGrant(tx, {
          memberAccountId: input.memberAccountId,
          parentAccountId: accountId,
          childAccountId: input.assetAccountId ?? accountId,
          roleId,
        });
      }

      if (roleIds.length > 0) {
        const pendingRequests = await tx.request.findMany({
          where: {
            action: 'access_invitation',
            senderId: accountId,
            recipientId: input.memberAccountId,
            status: 'pending',
          },
          select: { id: true, data: true },
        });
        const directRequestIds = pendingRequests
          .map((request) => request.id);

        if (directRequestIds.length > 0) {
          await tx.request.deleteMany({
            where: { id: { in: directRequestIds } },
          });
        }
      }
    });

    await logActivity(
      accountId,
      `Updated direct access roles for ${input.memberAccountId}: [${roleIds.join(', ')}]`,
      'Success',
    );

    revalidatePath('/access');
    revalidatePath('/access/memberTeam');
    revalidatePath(input.assetAccountId
      ? `/access/assignment?asset_id=${asset?.id}&member_id=${activeMembership.id}`
      : `/access/assignment?member_id=${activeMembership.id}`);
    return { success: true };
  } catch (error) {
    await logError('database', error, `updateDirectMemberAccess:${accountId}:${input.memberAccountId}`);
    return { success: false, error: 'Failed to update direct access.' };
  }
}

/** Removes one direct role grant without changing the member's other assignments. */
export async function removeDirectMemberRole(input: {
  accessId: string;
  memberAccountId: string;
  selectedAccountId?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const accessContext = await resolveAccessProfileContext({
    selectedProfile: input.selectedAccountId,
    requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS,
  });
  if (!accessContext) return { success: false, error: 'Permission denied.' };
  if (input.memberAccountId === accessContext.selectedProfile) {
    return { success: false, error: 'The account owner role cannot be removed.' };
  }

  try {
    const [removedAccess, removedAccountAccess] = await prisma.$transaction([
      prisma.access.deleteMany({
        where: {
          id: input.accessId,
          parentAccountId: accessContext.selectedProfile,
          memberAccountId: input.memberAccountId,
        },
      }),
      prisma.accessAccount.deleteMany({
        where: {
          id: input.accessId,
          parentId: accessContext.selectedProfile,
          memberAccountId: input.memberAccountId,
        },
      }),
    ]);
    if (removedAccess.count + removedAccountAccess.count === 0) return { success: false, error: 'Role assignment not found.' };

    await logActivity(accessContext.selectedProfile, `Removed direct role assignment ${input.accessId} for ${input.memberAccountId}`, 'Success');
    revalidatePath('/access');
    revalidatePath('/access/memberTeam');
    revalidatePath('/access/assignment');
    return { success: true };
  } catch (error) {
    await logError('database', error, `removeDirectMemberRole:${input.accessId}`);
    return { success: false, error: 'Failed to remove role assignment.' };
  }
}

/** Checks group membership or direct ownership for a known parent account. */
async function canRemoveFromParentGroup(parentAccountId: string, memberId: string): Promise<boolean> {
  if (parentAccountId === memberId) return true;
  const membership = await prisma.member.findFirst({
    where: {
      parentAccountId,
      accountId: memberId,
      status: 'active',
      role: 'owner',
    },
    select: { id: true },
  });
  return Boolean(membership);
}

/** Checks whether a member can remove an asset from its parent group. */
export async function canRemoveAssetFromGroup(asset_id: string, member_id: string): Promise<boolean> {
  const asset = await prisma.asset.findUnique({
    where: { id: asset_id },
    select: { parentAccountId: true, childAccountId: true },
  });
  if (!asset || !asset.childAccountId || asset.parentAccountId === asset.childAccountId) return false;
  return canRemoveFromParentGroup(asset.parentAccountId, member_id);
}

/** Checks whether an account can remove an application from its parent group. */
export async function canRemoveApplicationFromGroup(application_id: string, account_id: string): Promise<boolean> {
  const application = await prisma.application.findUnique({
    where: { id: application_id },
    select: { groupId: true },
  });
  if (!application) return false;
  return canRemoveFromParentGroup(application.groupId, account_id);
}

/** Checks whether an account can remove an account asset from its parent group. */
export async function canRemoveAccountFromGroup(asset_account_id: string, remover_account_id: string): Promise<boolean> {
  const assets = await prisma.asset.findMany({
    where: { childAccountId: asset_account_id },
    select: { parentAccountId: true },
  });
  return (await Promise.all(assets.map((asset) => canRemoveFromParentGroup(asset.parentAccountId, remover_account_id))))
    .some(Boolean);
}

export async function removeDirectAccountAsset(input: {
  assetId: string;
  selectedAccountId: string;
}): Promise<{ success: boolean; error?: string }> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId) return { success: false, error: 'Permission denied.' };

  try {
    const removedAccountId = await prisma.$transaction(async (tx) => {
      const asset = await tx.asset.findFirst({
        where: {
          id: input.assetId,
          parentAccountId: input.selectedAccountId,
          childAccountId: { not: null },
        },
        select: { parentAccountId: true, childAccountId: true },
      });
      if (!asset?.childAccountId) throw new Error('Account asset not found.');
      if (asset.parentAccountId === asset.childAccountId) {
        throw new Error('Your own account must remain attached as an asset.');
      }

      const allowed = asset.parentAccountId === authenticatedAccountId || Boolean(await tx.member.findFirst({
        where: {
          parentAccountId: asset.parentAccountId,
          accountId: authenticatedAccountId,
          status: 'active',
          role: 'owner',
        },
        select: { id: true },
      }));
      if (!allowed) throw new Error('You do not have permission to remove this account.');

      await tx.access.deleteMany({
        where: { parentAccountId: asset.parentAccountId, assetId: input.assetId },
      });
      await tx.accessAccount.deleteMany({
        where: { parentId: asset.parentAccountId, assetId: input.assetId },
      });
      const removedAsset = await tx.asset.deleteMany({
        where: { id: input.assetId, parentAccountId: asset.parentAccountId, childAccountId: asset.childAccountId },
      });
      if (removedAsset.count !== 1) throw new Error('Account asset not found.');

      await tx.asset.create({
        data: {
          parentAccountId: asset.childAccountId,
          childAccountId: asset.childAccountId,
          status: 'active',
        },
      });

      await tx.member.updateMany({
        where: {
          parentAccountId: asset.childAccountId,
          accountId: { not: authenticatedAccountId },
          role: 'owner',
        },
        data: { role: 'manager' },
      });
      await tx.member.upsert({
        where: {
          parentAccountId_accountId: {
            parentAccountId: asset.childAccountId,
            accountId: authenticatedAccountId,
          },
        },
        update: { status: 'active', role: 'owner' },
        create: {
          parentAccountId: asset.childAccountId,
          accountId: authenticatedAccountId,
          status: 'active',
          role: 'owner',
          details: {},
          addedOn: new Date(),
        },
        select: { id: true },
      });

      return asset.childAccountId;
    });

    revalidatePath('/access/assetAccounts');
    revalidatePath(`/access/assetAccounts/${input.assetId}`);
    revalidatePath('/access/memberTeam');
    revalidatePath('/access/assignment');
    revalidatePath(`/access/assetAccounts/${removedAccountId}`);
    return { success: true };
  } catch (error) {
    await logError('database', error, `removeDirectAccountAsset:${input.assetId}`);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to remove this account from the group.' };
  }
}

/**
 * Removes all access grants a member holds on the
 * active account, then revalidates the access pages.
 *
 * Security rules:
 * - The account owner's own grants cannot be removed by a delegated actor.
 *   Only the owner themselves (personalAccountId === accessTo) can
 *   remove their own access. A member who was granted access later cannot
 *   remove the grants of the account that originally owns the resource.
 */
export async function removeDirectMember(
  memberAccountId: string,
  selectedAccountId?: string | null,
): Promise<{ success: boolean; error?: string }> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId || !selectedAccountId || memberAccountId === selectedAccountId) return { success: false, error: 'Permission denied.' };
  const targetAccount = await prisma.account.findUnique({ where: { id: selectedAccountId }, select: { accountType: true } });
  if (!targetAccount) return { success: false, error: 'Permission denied.' };

  let actorRole: string | null = null;
  if (targetAccount.accountType === 'individual' && authenticatedAccountId === selectedAccountId) {
    actorRole = 'self';
  } else {
    const actorMembership = await prisma.member.findFirst({
      where: { parentAccountId: selectedAccountId, accountId: authenticatedAccountId, status: 'active' },
      select: { role: true },
    });
    actorRole = actorMembership?.role ?? null;
  }
  if (!actorRole || !['self', 'owner', 'guardian', 'manager'].includes(actorRole)) return { success: false, error: 'Permission denied.' };

  const targetMembership = await prisma.member.findFirst({
    where: { parentAccountId: selectedAccountId, accountId: memberAccountId, status: { in: ['active', 'invited'] } },
    select: { role: true },
  });
  if (!targetMembership || ['self', 'owner', 'guardian', 'dependent'].includes(targetMembership.role)) {
    return { success: false, error: 'This account role cannot be removed.' };
  }
  if (actorRole === 'manager' && !['manager', 'assistant'].includes(targetMembership.role)) {
    return { success: false, error: 'Managers can remove managers or assistants only.' };
  }

  const accessTo = selectedAccountId;

  try {
    const removal = await prisma.$transaction(async (tx) => {
      const removedMember = await tx.member.deleteMany({
        where: {
          parentAccountId: accessTo,
          accountId: memberAccountId,
          role: { notIn: ['self', 'owner', 'guardian', 'dependent'] },
        },
      });
      if (removedMember.count === 1) {
        await tx.access.deleteMany({
          where: {
            memberAccountId,
            parentAccountId: accessTo,
          },
        });
        await tx.accessAccount.deleteMany({
          where: { memberAccountId, parentId: accessTo },
        });
      }
      return removedMember;
    });
    if (removal.count !== 1) return { success: false, error: 'This account role cannot be removed.' };

    await logActivity(accessTo, `Removed all direct access for ${memberAccountId}`, 'Success');
    revalidatePath('/access');
    revalidatePath('/access/memberTeam');
    return { success: true };
  } catch (error) {
    await logError('database', error, `removeDirectMember:${memberAccountId}`);
    return { success: false, error: 'Failed to remove access.' };
  }
}

export type DirectMemberRoleUpdate = 'manager' | 'assistant';

/** Checks whether the signed-in active team member may update a member's assignable role. */
export async function canUpdateDirectMemberRole(
  parentAccountId: string,
  memberId: string,
): Promise<{ allowed: boolean; actorRole: string | null; memberRole: string | null }> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId) return { allowed: false, actorRole: null, memberRole: null };

  const [actor, target] = await Promise.all([
    prisma.member.findFirst({
      where: { parentAccountId, accountId: authenticatedAccountId, status: 'active' },
      select: { role: true },
    }),
    prisma.member.findFirst({
      where: { parentAccountId, id: memberId, status: 'active' },
      select: { role: true },
    }),
  ]);
  const actorRole = actor?.role ?? null;
  const memberRole = target?.role ?? null;
  const canManageTeamRole = actorRole !== null && ['self', 'owner', 'manager', 'guardian'].includes(actorRole);
  const canUpdateAssignableRole = memberRole === 'manager' || memberRole === 'assistant';
  return {
    allowed: canManageTeamRole && canUpdateAssignableRole,
    actorRole,
    memberRole,
  };
}

/** Updates an active same-parent member between manager and member roles. */
export async function updateDirectMemberRole(input: {
  parentAccountId: string;
  memberId: string;
  role: DirectMemberRoleUpdate;
}): Promise<{ success: boolean; error?: string }> {
  const eligibility = await canUpdateDirectMemberRole(input.parentAccountId, input.memberId);
  if (!eligibility.allowed) return { success: false, error: 'You cannot update this member role.' };

  try {
    const updated = await prisma.member.updateMany({
      where: {
        parentAccountId: input.parentAccountId,
        id: input.memberId,
        status: 'active',
        role: { in: ['manager', 'assistant'] },
      },
      data: { role: input.role },
    });
    if (updated.count !== 1) return { success: false, error: 'This member role could not be updated.' };

    await logActivity(input.parentAccountId, `Updated team member role to ${input.role}`, 'Success');
    revalidatePath('/access/memberTeam');
    revalidatePath('/access/assignment');
    return { success: true };
  } catch (error) {
    await logError('database', error, `updateDirectMemberRole:${input.memberId}`);
    return { success: false, error: 'Failed to update this member role.' };
  }
}

/**
 * Cancels a pending account access invitation sent to a member.
 */
export async function cancelDirectInvitation(
  recipientAccountId: string,
  selectedAccountId?: string | null,
): Promise<{ success: boolean; error?: string }> {
  const accessContext = await resolveAccessProfileContext({
    selectedProfile: selectedAccountId,
    requiredPermissions: ACCESS_TEAM_REMOVE_PERMISSIONS,
  });
  if (!accessContext) return { success: false, error: 'Permission denied.' };

  const senderAccountId = accessContext.selectedProfile;

  try {
    const requests = await prisma.request.findMany({
      where: {
        action: 'access_invitation',
        senderId: senderAccountId,
        recipientId: recipientAccountId,
        status: 'pending',
      },
      select: { id: true, data: true },
    });
    const directRequestIds = requests.map((request) => request.id);
    if (directRequestIds.length > 0) {
      await prisma.$transaction([
        prisma.request.deleteMany({ where: { id: { in: directRequestIds } } }),
        prisma.notification.deleteMany({
          where: {
            OR: directRequestIds.map((requestId) => ({
              detail: { path: ['requestId'], equals: requestId },
            })),
          },
        }),
      ]);
    }

    revalidatePath('/access');
    revalidatePath('/access/memberTeam');
    return { success: true };
  } catch (error) {
    await logError('database', error, `cancelDirectInvitation:${recipientAccountId}`);
    return { success: false, error: 'Failed to cancel invitation.' };
  }
}

/** Authorizes and sends a team invitation using the target account's database account type. */
export async function inviteDirectMember(
  recipientAccountId: string,
  selectedAccountId?: string | null,
  _workingProfile?: string | null,
): Promise<{ success: boolean; error?: string }> {
  const authenticatedAccountId = await getPersonalAccountId();
  if (!authenticatedAccountId || !selectedAccountId) return { success: false, error: 'Permission denied.' };

  const targetAccount = await prisma.account.findUnique({
    where: { id: selectedAccountId },
    select: { accountType: true },
  });
  if (!targetAccount) return { success: false, error: 'Permission denied.' };

  const invitationMemberRole: 'assistant' = 'assistant';
  let actorRole: string | null = targetAccount.accountType === 'individual' && authenticatedAccountId === selectedAccountId ? 'self' : null;
  if (!actorRole) {
    const membership = await prisma.member.findFirst({
      where: {
        parentAccountId: selectedAccountId,
        accountId: authenticatedAccountId,
        status: 'active',
      },
      select: { role: true },
    });
    actorRole = membership?.role ?? null;
  }

  const canInviteAssistant = targetAccount.accountType === 'individual'
    ? actorRole === 'self' || actorRole === 'manager'
    : targetAccount.accountType === 'brand'
      ? actorRole === 'owner' || actorRole === 'manager'
      : targetAccount.accountType === 'dependent'
        ? actorRole === 'guardian' || actorRole === 'manager'
        : false;
  if (!canInviteAssistant) {
    return { success: false, error: 'Permission denied.' };
  }

  const senderAccountId = selectedAccountId;

  try {
    // Prevent inviting self
    if (recipientAccountId === senderAccountId) {
      return { success: false, error: 'You cannot invite yourself.' };
    }

    const recipient = await prisma.account.findUnique({
      where: { id: recipientAccountId },
      select: { accountType: true },
    });
    if (!recipient) return { success: false, error: 'Account not found.' };
    if (recipient.accountType !== 'individual') {
      return { success: false, error: 'Only individual accounts can be invited to a team.' };
    }

    // Check for existing grants
    const existingGrant = await prisma.member.findFirst({
      where: {
        parentAccountId: senderAccountId,
        accountId: recipientAccountId,
      },
      select: { id: true },
    });
    if (existingGrant) {
      return { success: false, error: 'This account already has access.' };
    }

    // Check for existing pending invitation
    const existingInvitation = await prisma.request.findFirst({
      where: {
        action: 'access_invitation',
        senderId: senderAccountId,
        recipientId: recipientAccountId,
        status: 'pending',
      },
      select: { id: true },
    });
    if (existingInvitation) {
      return { success: false, error: 'An invitation has already been sent to this account.' };
    }

    // Invitation expires 7 days from now
    const expiresOn = new Date();
    expiresOn.setDate(expiresOn.getDate() + 7);

    await prisma.$transaction(async (tx) => {
      const request = await tx.request.create({
        data: {
          action: 'access_invitation',
          senderId: senderAccountId,
          recipientId: recipientAccountId,
          status: 'pending',
          data: {
            parentAccountId: senderAccountId,
            invitationMemberRole,
            expiresOn: expiresOn.toISOString(),
          },
        },
      });

      await tx.notification.create({
        data: {
          accountId: recipientAccountId,
          action: 'access_invitation',
          title: 'Access Invitation',
          message: 'You have received an access invitation.',
          type: 'info',
          read: false,
          deletableOn: expiresOn,
          detail: {
            requestId: request.id,
          },
        },
      });
    });

    revalidatePath('/access');
    revalidatePath('/access/memberTeam');
    revalidatePath(`/access/assignment?account=${recipientAccountId}`);
    await logActivity(recipientAccountId, 'access.team.add', 'Success', undefined, authenticatedAccountId, undefined, [{ targetAccountId: senderAccountId }]);
    return { success: true };
  } catch (error) {
    await logError('database', error, `inviteDirectMember:${recipientAccountId}`);
    return { success: false, error: 'Failed to send invitation.' };
  }
}
