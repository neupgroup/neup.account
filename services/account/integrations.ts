"use server";

import prisma from "@neup/core/database/prisma";

/** Validate the application secret and return the fields needed by bridge routes. */
export async function getBridgeApplicationCredentials(appId: string) {
  return prisma.application.findUnique({
    where: { id: appId },
    select: { id: true, appSecret: true, status: true, party: true },
  });
}

/** Create or reuse the account connection requested by an authenticated bridge caller. */
export async function ensureBridgeAccountConnection(input: {
  accountId: string;
  appId: string;
  defaultRoleId: string | null;
}) {
  return prisma.connection.upsert({
    where: {
      accountId_appId: { accountId: input.accountId, appId: input.appId },
    },
    update: {},
    create: {
      accountId: input.accountId,
      appId: input.appId,
      status: "active",
      ...(input.defaultRoleId ? { roleId: input.defaultRoleId } : {}),
    },
    select: { id: true, status: true },
  });
}

/** Return the public account fields used by the account lookup endpoint. */
export async function getBridgeLookupAccount(accountId: string) {
  return prisma.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      displayName: true,
      displayImage: true,
      accountType: true,
      details: true,
      createdAt: true,
      individualProfile: {
        select: {
          firstName: true,
          middleName: true,
          lastName: true,
          dateOfBirth: true,
          details: true,
        },
      },
      brandProfile: { select: { brandName: true } },
      neupIds: {
        where: { isPrimary: true },
        select: { neupId: true },
        take: 1,
      },
    },
  });
}

/** Read a connection by its id or by the account/application pair. */
export async function getBridgeLookupConnection(input: {
  appId: string;
  accountId?: string | null;
  connectionId?: string | null;
}) {
  if (input.connectionId) {
    return prisma.connection.findUnique({
      where: { id: input.connectionId },
      select: {
        id: true,
        accountId: true,
        appId: true,
        status: true,
        connectedAt: true,
      },
    });
  }
  if (!input.accountId) return null;
  return prisma.connection.findUnique({
    where: {
      accountId_appId: { accountId: input.accountId, appId: input.appId },
    },
    select: {
      id: true,
      accountId: true,
      appId: true,
      status: true,
      connectedAt: true,
    },
  });
}

/** Return the timestamp of the latest account session, if one exists. */
export async function getBridgeLookupLastActive(
  accountId: string,
): Promise<string | null> {
  const session = await prisma.authnSession.findFirst({
    where: { accountId },
    orderBy: { lastLoggedIn: "desc" },
    select: { lastLoggedIn: true },
  });
  return session?.lastLoggedIn?.toISOString() ?? null;
}
