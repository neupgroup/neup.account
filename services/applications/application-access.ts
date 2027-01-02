/**
 * services/applications/application-access.ts
 *
 * Returns normalized AccessApplication rows for the given app — i.e. who has been
 * granted what role by whom, within this application's scope.
 *
 * Pagination:
 *   Offset mode  — ?start=0&end=100
 *   Cursor mode  — ?startFrom=<grantId>&limit=100
 *
 * Date filtering: not applicable (AccessApplication has no timestamp).
 * fromDate/toDate are accepted but silently ignored.
 *
 * Auth: appId + appSecret as query params.
 */

import prisma from "@neup/core/database/prisma";
import { logError } from "@/services/error-logger";
import {
  deriveLegacyRoleScopesFromPolicy,
  normalizeAuthzScopeFor,
  normalizeSingleAuthzScopeLevel,
} from "@/services/applications/authz-scope-policy";
import { normalizeApplicationId } from "@/services/applications/identifiers";
import { listApplicationAccessGrants } from "@/services/applications/access-grants";
import { getGroupIdForAccount } from "@/services/group-lookup";

/*
::neup.documentation::application-access-service
::title Application Access Export Service

Builds the paginated access-grant export for an application.

::public

This file owns bridge credentials and pagination; shared application-access services own grant lookup and role permission resolution.

::public end

::private

The route owns the GET versus POST contract. This file owns the query semantics for `accountId` and `forAccount`.

::private end

::end
*/

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ApplicationAccessResult =
  | {
      status: 200;
      body: {
        success: true;
        columns: string[];
        data: Record<string, unknown>[];
        meta: {
          total: number;
          returned: number;
          startedAt: string | null;
          endedAt: string | null;
        };
      };
    }
  | {
      status: 400 | 401 | 500;
      body: { success: false; error: string; error_description?: string };
    };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const PAGE_LIMIT = 100;

function clampLimit(raw: string | null): number {
  const n = raw ? parseInt(raw, 10) : PAGE_LIMIT;
  return Number.isFinite(n) && n > 0 ? Math.min(n, PAGE_LIMIT) : PAGE_LIMIT;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

/*
::neup.documentation::get-application-access
::function getApplicationAccess(params)

Returns paginated access-grant export rows for an application.

::public

The function can return the full app-wide export or a narrowed relationship export depending on `accountId` and `forAccount`.

::public end

::private

Application grants come from `AccessApplication` and use the same normalized role data as the application management services.

::private end

::end
*/
export async function getApplicationAccess(params: {
  appId: string | null;
  appSecret: string | null;
  accountId: string | null;
  forAccount: string | null;
  start: string | null;
  end: string | null;
  startFrom: string | null;
  limit: string | null;
  fromDate: string | null;
  toDate: string | null;
}): Promise<ApplicationAccessResult> {
  const appId = normalizeApplicationId(params.appId);
  const { appSecret, accountId, forAccount, start, end, startFrom, limit } =
    params;

  // 1. Validate credentials
  if (!appId || !appSecret) {
    return {
      status: 400,
      body: { success: false, error: "appId and appSecret are required." },
    };
  }

  try {
    const application = await prisma.application.findUnique({
      where: { id: appId },
      select: { id: true, appSecret: true },
    });

    if (!application || application.appSecret !== appSecret) {
      return {
        status: 401,
        body: { success: false, error: "Invalid application credentials." },
      };
    }

    // 2. Resolve pagination
    let take: number;
    let skip: number | undefined;
    let cursorId: string | undefined;

    if (startFrom) {
      take = clampLimit(limit);
      cursorId = startFrom;
    } else {
      const startIdx = start ? parseInt(start, 10) : 0;
      const endIdx = end ? parseInt(end, 10) : PAGE_LIMIT;
      skip = Number.isFinite(startIdx) && startIdx >= 0 ? startIdx : 0;
      take =
        Number.isFinite(endIdx) && endIdx > skip
          ? Math.min(endIdx - skip, PAGE_LIMIT)
          : PAGE_LIMIT;
    }

    const anyOf: Array<{ parentId?: string; memberAccountId?: string }> = [];
    if (accountId && forAccount) {
      const [accountParentId, forAccountParentId] = await Promise.all([
        getGroupIdForAccount(accountId),
        getGroupIdForAccount(forAccount),
      ]);
      if (forAccountParentId)
        anyOf.push({
          memberAccountId: accountId,
          parentId: forAccountParentId,
        });
      if (accountParentId)
        anyOf.push({ memberAccountId: forAccount, parentId: accountParentId });
    } else if (accountId) {
      const parentId = await getGroupIdForAccount(accountId);
      anyOf.push({ memberAccountId: accountId });
      if (parentId) anyOf.push({ parentId });
    } else if (forAccount) {
      const parentId = await getGroupIdForAccount(forAccount);
      if (parentId) anyOf.push({ parentId });
    }

    const hasRelationshipFilter = Boolean(accountId || forAccount);
    const allGrants =
      hasRelationshipFilter && anyOf.length === 0
        ? []
        : await listApplicationAccessGrants({
            applicationId: appId,
            ...(anyOf.length ? { anyOf } : {}),
          });
    const total = allGrants.length;
    let pageStart = skip ?? 0;
    if (cursorId) {
      const cursorIndex = allGrants.findIndex((grant) => grant.id === cursorId);
      pageStart = cursorIndex >= 0 ? cursorIndex + 1 : total;
    }
    const grants = allGrants.slice(pageStart, pageStart + take);
    const [groups, accounts, roles] = await Promise.all([
      prisma.group.findMany({
        where: {
          id: {
            in: Array.from(new Set(grants.map((grant) => grant.parentId))),
          },
        },
        select: {
          id: true,
          type: true,
          parentMembers: {
            where: {
              role: { in: ["self", "owner", "ownerDependent", "guardian"] },
            },
            orderBy: { addedOn: "asc" },
            take: 1,
            select: {
              accountId: true,
              individualProfile: {
                select: { account: { select: { displayName: true } } },
              },
            },
          },
        },
      }),
      prisma.account.findMany({
        where: {
          id: {
            in: Array.from(
              new Set(grants.map((grant) => grant.memberAccountId)),
            ),
          },
        },
        select: { id: true, displayName: true, accountType: true },
      }),
      prisma.role.findMany({
        where: {
          appId,
          OR: [
            { id: { in: grants.map((grant) => grant.roleId) } },
            { name: { in: grants.map((grant) => grant.roleName) } },
          ],
        },
        select: {
          id: true,
          name: true,
          description: true,
          scopeFor: true,
          scopeLevel: true,
        },
      }),
    ]);
    const groupById = new Map(groups.map((group) => [group.id, group]));
    const accountById = new Map(
      accounts.map((account) => [account.id, account]),
    );
    const roleByKey = new Map(
      roles.flatMap((role) => [
        [role.id, role] as const,
        [role.name, role] as const,
      ]),
    );

    // 5. Shape rows
    const columns = [
      "grantId",
      "status",
      "pushed",
      "accessTo",
      "ownerDisplayName",
      "ownerAccountType",
      "memberId",
      "targetDisplayName",
      "targetAccountType",
      "roleId",
      "roleName",
      "roleDescription",
      "roleScope",
      "permissions",
    ];

    const data = grants.map((g) => {
      const group = groupById.get(g.parentId);
      const memberAccount = accountById.get(g.memberAccountId);
      const role = roleByKey.get(g.roleId);
      return {
        grantId: g.id,
        status: "active",
        pushed: false,
        accessTo: group?.parentMembers[0]?.accountId ?? null,
        ownerDisplayName:
          group?.parentMembers[0]?.individualProfile.account.displayName ??
          null,
        ownerAccountType: group?.type ?? null,
        memberId: memberAccount?.id ?? null,
        targetDisplayName: memberAccount?.displayName ?? null,
        targetAccountType: memberAccount?.accountType ?? null,
        roleId: role?.id ?? g.roleId,
        roleName: role?.name ?? g.roleName,
        roleDescription: role?.description ?? null,
        roleScope: role
          ? deriveLegacyRoleScopesFromPolicy(
              normalizeAuthzScopeFor(role.scopeFor),
              normalizeSingleAuthzScopeLevel(role.scopeLevel),
            )
          : [],
        permissions: g.permissions.map((name) => ({
          permissionId: null,
          permissionName: name,
          permissionTag: null,
          denormalized: [name],
        })),
      };
    });

    const startedAt = grants.length > 0 ? grants[0].id : null;
    const endedAt = grants.length > 0 ? grants[grants.length - 1].id : null;

    return {
      status: 200,
      body: {
        success: true,
        columns,
        data,
        meta: {
          total,
          returned: data.length,
          startedAt,
          endedAt,
        },
      },
    };
  } catch (error) {
    await logError("auth", error, `application/access:${appId}`);
    return {
      status: 500,
      body: { success: false, error: "Internal server error." },
    };
  }
}
