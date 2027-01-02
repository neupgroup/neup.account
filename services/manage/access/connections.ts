"use server";

import prisma from "@neup/core/database/prisma";
import {
  getActiveAccountId,
  getPersonalAccountId,
} from "@/services/account/verify";
import { getUserProfile } from "@/services/user";
import { logError } from "@/services/error-logger";
import { checkPermissions } from "@/services/user";
import { getGroupIdForAccount } from "@/services/group-lookup";
import { listApplicationConnectionGrants } from "@/services/applications/connection-grants";
import { listApplicationAccessGrants } from "@/services/applications/access-grants";
import { APPLICATION_ACCESS_ROLE_OPTIONS } from "@/services/manage/access/application-role-options";
import {
  ACCESS_APPLICATION_ADD_PERMISSIONS,
  ACCESS_APPLICATION_VIEW_PERMISSIONS,
  ACCESS_CONNECTION_VIEW_PERMISSIONS,
} from "@/inapp/permissions/access-view-permissions";

/*
::neup.documentation::access-connection-pages
::title Connection Access Page Data

Loads connection and application access page data for the manage UI.

::public

This module returns connected application summaries, connection details, and current access assignments for the manage pages.

::public end

::private

Assignment mutations and NeupID resolution live in the application-grants module.

::private end

::end
*/

export type AppWithAccess = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  status: string | null;
  connectedAt: Date;
  // Roles/permissions the current user holds on this app
  myRoles: Array<{ roleId: string }>;
  // Other accounts that have been granted access by the current user
  grantees: Array<{
    accountId: string;
    displayName: string;
    roles: string[];
  }>;
  // Roles available to assign (defined on this app)
  availableRoles: Array<{
    id: string;
    name: string;
    description: string | null;
  }>;
  // Whether the current user owns this app (can assign others)
  isOwner: boolean;
};

export type ConnectionPageItem = {
  id: string;
  appId: string;
  appName: string;
  appDescription: string | null;
  appIcon: string | null;
  appStatus: string | null;
  connectedAt: Date;
  connectionStatus: string;
  roleId: string | null;
  roleName: string | null;
  roleDescription: string | null;
  accessCount: number;
};

export type ConnectionAccessMember = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
  roles: Array<{
    roleId: string;
    roleName: string;
    roleDescription: string | null;
  }>;
};

function resolveProfileDisplayName(
  accountId: string,
  profile: Awaited<ReturnType<typeof getUserProfile>> | null,
): string {
  return (
    profile?.nameDisplay ||
    [profile?.nameFirst, profile?.nameLast].filter(Boolean).join(" ").trim() ||
    accountId
  );
}

type ApplicationAccessPageOptions = {
  ownerOnly?: boolean;
  accountId?: string | null;
  skipPermissionCheck?: boolean;
};

export type ConnectionDetail = {
  id: string;
  appId: string;
  appName: string;
  appDescription: string | null;
  appIcon: string | null;
  appStatus: string | null;
  connectedAt: Date;
  connectionStatus: string;
  roleId: string | null;
  roleName: string | null;
  roleDescription: string | null;
  accessCount: number;
  availableRoles: Array<{
    id: string;
    name: string;
    description: string | null;
  }>;
  canGrantDirectAccess: boolean;
  members: ConnectionAccessMember[];
};

// ── Fetch page data ───────────────────────────────────────────────────────────

export async function getApplicationAccessPageData(
  options?: ApplicationAccessPageOptions,
): Promise<AppWithAccess[]> {
  const personalAccountId =
    options?.accountId ?? (await getPersonalAccountId());
  if (!personalAccountId) return [];

  try {
    // All apps the user is connected to
    const connections = await prisma.connection.findMany({
      where: {
        accountId: personalAccountId,
        appId: { not: "neup.account" },
      },
      select: {
        connectedAt: true,
        application: {
          select: {
            id: true,
            groupId: true,
            name: true,
            description: true,
            icon: true,
            status: true,
          },
        },
      },
      orderBy: { connectedAt: "desc" },
    });

    const results = await Promise.all(
      connections.map(async (conn) => {
        const app = conn.application;

        // Current user's own grants on this app
        const myGrants = await prisma.accessApplication.findMany({
          where: {
            parentId: app.groupId,
            applicationId: app.id,
            member: { individualProfile: { accountId: personalAccountId } },
          },
          select: {
            role: true,
          },
        });

        // Grants the current user has issued to others on this app
        // (accessTo = current user, memberId != current user)
        const outboundGrants = await prisma.accessApplication.findMany({
          where: {
            parentId: app.groupId,
            applicationId: app.id,
            member: {
              individualProfile: { accountId: { not: personalAccountId } },
            },
          },
          select: {
            member: {
              select: { individualProfile: { select: { accountId: true } } },
            },
            role: true,
          },
        });

        // Group outbound grants by target account
        const granteeMap = new Map<string, string[]>();
        for (const g of outboundGrants) {
          const granteeAccountId = g.member.individualProfile.accountId;
          if (!granteeMap.has(granteeAccountId))
            granteeMap.set(granteeAccountId, []);
          granteeMap.get(granteeAccountId)!.push(g.role);
        }

        // Resolve display names for grantees
        const grantees = await Promise.all(
          Array.from(granteeMap.entries()).map(async ([accountId, roles]) => {
            const profile = await getUserProfile(accountId);
            const displayName =
              profile?.nameDisplay ||
              (profile?.nameFirst || profile?.nameLast
                ? `${profile.nameFirst ?? ""} ${profile.nameLast ?? ""}`.trim()
                : null) ||
              accountId;
            return { accountId, displayName, roles };
          }),
        );

        // Roles available on this app
        const availableRoles = APPLICATION_ACCESS_ROLE_OPTIONS;

        const myRoleRows = myGrants.map((g) => ({ roleId: g.role }));
        const isOwner = myRoleRows.some((g) => g.roleId === "administrator");

        return {
          id: app.id,
          name: app.name,
          description: app.description,
          icon: app.icon,
          status: app.status,
          connectedAt: conn.connectedAt,
          myRoles: myRoleRows,
          grantees,
          availableRoles,
          isOwner,
        } satisfies AppWithAccess;
      }),
    );

    if (options?.ownerOnly) {
      return results.filter((app) => app.isOwner);
    }

    return results;
  } catch (error) {
    await logError("database", error, "getApplicationAccessPageData");
    return [];
  }
}

export async function getConnectionPageData(
  selectedAccountId?: string | null,
  options: { skipPermissionCheck?: boolean; memberAccountId?: string } = {},
): Promise<ConnectionPageItem[]> {
  if (!options.skipPermissionCheck) {
    const canView = await checkPermissions([
      ...ACCESS_CONNECTION_VIEW_PERMISSIONS,
    ]);
    if (!canView) return [];
  }

  const accountId = selectedAccountId ?? (await getActiveAccountId());
  if (!accountId) return [];

  try {
    const parentId = options.memberAccountId
      ? await getGroupIdForAccount(accountId)
      : null;
    const grantedConnectionIds =
      options.memberAccountId && parentId
        ? await listApplicationConnectionGrants({
            parentId,
            memberAccountId: options.memberAccountId,
          }).then((rows) => rows.map((row) => row.assetConnectionId))
        : options.memberAccountId
          ? []
          : null;
    const connections = await prisma.connection.findMany({
      where: {
        accountId,
        appId: { not: "neup.account" },
        ...(grantedConnectionIds ? { id: { in: grantedConnectionIds } } : {}),
      },
      select: {
        id: true,
        connectedAt: true,
        status: true,
        application: {
          select: {
            id: true,
            groupId: true,
            name: true,
            description: true,
            icon: true,
            status: true,
          },
        },
      },
      orderBy: { connectedAt: "desc" },
    });

    const accessRows = connections.length
      ? (
          await Promise.all(
            connections.map(({ application }) =>
              listApplicationAccessGrants({
                applicationId: application.id,
                parentId: application.groupId,
              }),
            ),
          )
        ).flat()
      : [];

    const memberIdsByApplication = new Map<string, Set<string>>();
    for (const row of accessRows) {
      const appId = row.applicationId;
      const memberIds = memberIdsByApplication.get(appId) ?? new Set<string>();
      if (row.memberAccountId !== accountId) memberIds.add(row.memberAccountId);
      memberIdsByApplication.set(appId, memberIds);
    }

    return connections.map((connection) => {
      const memberIds = new Set(
        memberIdsByApplication.get(connection.application.id) ?? [],
      );
      memberIds.add(accountId);

      return {
        id: connection.id,
        appId: connection.application.id,
        appName: connection.application.name,
        appDescription: connection.application.description,
        appIcon: connection.application.icon,
        appStatus: connection.application.status,
        connectedAt: connection.connectedAt,
        connectionStatus: connection.status,
        roleId: null,
        roleName: null,
        roleDescription: null,
        accessCount: memberIds.size,
      };
    });
  } catch (error) {
    await logError("database", error, "getConnectionPageData");
    return [];
  }
}

export async function getConnectionDetail(
  connectionId: string,
  selectedAccountId?: string | null,
  options: { skipPermissionCheck?: boolean } = {},
): Promise<ConnectionDetail | null> {
  if (!options.skipPermissionCheck) {
    const canView = await checkPermissions([
      ...ACCESS_CONNECTION_VIEW_PERMISSIONS,
    ]);
    if (!canView) return null;
  }

  const accountId = selectedAccountId ?? (await getActiveAccountId());
  if (!accountId) return null;

  try {
    const [connection, canGrantDirectAccess] = await Promise.all([
      prisma.connection.findFirst({
        where: {
          id: connectionId,
          accountId,
          appId: { not: "neup.account" },
        },
        select: {
          id: true,
          connectedAt: true,
          status: true,
          application: {
            select: {
              id: true,
              groupId: true,
              name: true,
              description: true,
              icon: true,
              status: true,
            },
          },
        },
      }) as any,
      checkPermissions([...ACCESS_APPLICATION_ADD_PERMISSIONS]),
    ]);

    if (!connection) return null;

    const [accessRows, availableRoles] = await Promise.all([
      prisma.accessApplication.findMany({
        where: {
          parentId: connection.application.groupId,
          applicationId: connection.application.id,
        },
        select: {
          member: {
            select: {
              individualProfile: {
                select: {
                  accountId: true,
                  account: {
                    select: { id: true, displayName: true, displayImage: true },
                  },
                },
              },
            },
          },
          role: true,
        },
      }),
      Promise.resolve(APPLICATION_ACCESS_ROLE_OPTIONS),
    ]);

    const memberMap = new Map<string, ConnectionAccessMember>();
    for (const row of accessRows) {
      const memberAccountId = row.member.individualProfile.accountId;
      if (!memberAccountId) continue;

      const displayName =
        row.member.individualProfile.account.displayName || memberAccountId;

      const existing = memberMap.get(memberAccountId);
      const roles = [
        { roleId: row.role, roleName: row.role, roleDescription: null },
      ];

      if (existing) {
        const merged = new Map(
          existing.roles.map((role) => [role.roleId, role]),
        );
        for (const role of roles) merged.set(role.roleId, role);
        existing.roles = Array.from(merged.values());
      } else {
        memberMap.set(memberAccountId, {
          accountId: memberAccountId,
          displayName,
          accountPhoto:
            row.member.individualProfile.account.displayImage ?? undefined,
          roles,
        });
      }
    }

    const ownerProfile = await getUserProfile(accountId);
    const existingOwner = memberMap.get(accountId);
    const ownerRoles = existingOwner?.roles ?? [];

    memberMap.set(accountId, {
      accountId,
      displayName: resolveProfileDisplayName(accountId, ownerProfile),
      accountPhoto: ownerProfile?.accountPhoto,
      roles: ownerRoles,
    });

    const members = Array.from(memberMap.values()).sort((left, right) => {
      if (left.accountId === accountId) return -1;
      if (right.accountId === accountId) return 1;
      return left.displayName.localeCompare(right.displayName);
    });

    return {
      id: connection.id,
      appId: connection.application.id,
      appName: connection.application.name,
      appDescription: connection.application.description,
      appIcon: connection.application.icon,
      appStatus: connection.application.status,
      connectedAt: connection.connectedAt,
      connectionStatus: connection.status,
      roleId: ownerRoles[0]?.roleId ?? null,
      roleName: ownerRoles[0]?.roleName ?? null,
      roleDescription: ownerRoles[0]?.roleDescription ?? null,
      accessCount: memberMap.size,
      availableRoles,
      canGrantDirectAccess,
      members,
    };
  } catch (error) {
    await logError("database", error, `getConnectionDetail:${connectionId}`);
    return null;
  }
}
