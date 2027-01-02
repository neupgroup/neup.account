import "server-only";

import prisma from "@neup/core/database/prisma";
import type {
  ApplicationDetailsV2,
  FlatAppItem,
} from "@/services/applications/types";
import {
  normalizeAccess,
  normalizeEndpoints,
  normalizePolicies,
} from "@/services/applications/manage-shared";

type ConnectionViewContext = {
  actorAccountId: string;
  selectedAccountId: string;
};

/** Resolves the selected account and checks the fixed role rules for connection viewing. */
export async function getConnectionsViewContext(
  actorAccountId: string,
  requestedAccountId?: string | null,
): Promise<ConnectionViewContext | null> {
  const selectedAccountId = requestedAccountId?.trim() || actorAccountId;
  const [selectedAccount, parentAssets] = await Promise.all([
    prisma.account.findUnique({
      where: { id: selectedAccountId },
      select: { accountType: true },
    }),
    prisma.asset.findMany({
      where: { childAccountId: selectedAccountId, status: "active" },
      select: { parentAccountId: true },
    }),
  ]);
  if (!selectedAccount) return null;

  const parentAccountIds = Array.from(
    new Set([
      selectedAccountId,
      ...parentAssets.map((asset) => asset.parentAccountId),
    ]),
  );
  const memberships = await prisma.member.findMany({
    where: {
      parentAccountId: { in: parentAccountIds },
      accountId: actorAccountId,
      status: "active",
    },
    select: { role: true },
  });
  const roles = new Set(memberships.map(({ role }) => role));

  const canView =
    selectedAccount.accountType === "dependent"
      ? roles.has("guardian") || roles.has("dependent") || roles.has("manager")
      : selectedAccount.accountType === "brand"
        ? roles.has("owner") || roles.has("manager")
        : selectedAccount.accountType === "individual"
          ? selectedAccountId === actorAccountId || roles.has("manager")
          : false;

  return canView ? { actorAccountId, selectedAccountId } : null;
}

/** Lists connected applications for an already authorized account. */
export async function getConnectionsForAccount(
  accountId: string,
): Promise<FlatAppItem[]> {
  const connections = await prisma.connection.findMany({
    where: { accountId },
    select: {
      connectedAt: true,
      application: { select: { id: true, name: true, icon: true } },
    },
    orderBy: { connectedAt: "desc" },
  });

  return connections.map((connection) => ({
    id: connection.application.id,
    name: connection.application.name,
    icon: connection.application.icon || undefined,
    source: "connected",
    connectedAt: connection.connectedAt.toISOString(),
  }));
}

/** Loads connected application details without consulting application permissions. */
export async function getConnectedApplicationDetails(
  accountId: string,
  appId: string,
): Promise<ApplicationDetailsV2 | null> {
  const connection = await prisma.connection.findUnique({
    where: { accountId_appId: { accountId, appId } },
    select: {
      connectedAt: true,
      application: {
        select: {
          id: true,
          name: true,
          description: true,
          icon: true,
          website: true,
          status: true,
          isInternal: true,
          responseFields: true,
          usePermissionFrom: true,
          policies: true,
          endpoints: true,
        },
      },
    },
  });
  if (!connection) return null;

  const application = connection.application;
  return {
    id: application.id,
    usePermissionFrom: application.usePermissionFrom,
    name: application.name,
    description: application.description || undefined,
    icon: application.icon || undefined,
    website: application.website || undefined,
    status: application.status || undefined,
    isInternal: application.isInternal,
    connectedAt: connection.connectedAt.toISOString(),
    configuredAccess: normalizeAccess(application.responseFields),
    accessedData: [],
    hasUsedApp: false,
    policies: normalizePolicies(application.policies),
    endpoints: normalizeEndpoints(application.endpoints),
    canEdit: false,
    canDelete: false,
  };
}
