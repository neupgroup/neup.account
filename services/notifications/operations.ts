import prisma from "@neup/core/database/prisma";
import type { Prisma } from "@/prisma/client";

export type NotificationTargetResolution =
  | { ok: true; applicationId: string; accountId: string | null; party: number }
  | {
      ok: false;
      reason:
        | "target_conflict"
        | "credentials_required"
        | "connection_missing"
        | "invalid_credentials"
        | "application_inactive"
        | "target_mismatch";
    };

/** Resolves an application credential and optional account/connection target. */
export async function resolveNotificationTarget(input: {
  applicationId: string | null;
  appSecret: string | null;
  accountId: string | null;
  connectionId: string | null;
}): Promise<NotificationTargetResolution> {
  if (input.accountId && input.connectionId)
    return { ok: false, reason: "target_conflict" };
  if (!input.applicationId || !input.appSecret)
    return { ok: false, reason: "credentials_required" };

  if (input.connectionId) {
    const connection = await prisma.connection.findUnique({
      where: { id: input.connectionId },
      select: {
        accountId: true,
        appId: true,
        application: { select: { appSecret: true, status: true, party: true } },
      },
    });
    if (!connection) return { ok: false, reason: "connection_missing" };
    if (
      connection.appId !== input.applicationId ||
      connection.application.appSecret !== input.appSecret
    ) {
      return { ok: false, reason: "invalid_credentials" };
    }
    if (
      connection.application.status === "blocked" ||
      connection.application.status === "rejected"
    ) {
      return { ok: false, reason: "application_inactive" };
    }
    if (input.accountId && input.accountId !== connection.accountId)
      return { ok: false, reason: "target_mismatch" };
    return {
      ok: true,
      applicationId: connection.appId,
      accountId: connection.accountId,
      party: connection.application.party,
    };
  }

  const application = await prisma.application.findUnique({
    where: { id: input.applicationId },
    select: { id: true, appSecret: true, status: true, party: true },
  });
  if (!application || application.appSecret !== input.appSecret)
    return { ok: false, reason: "invalid_credentials" };
  if (application.status === "blocked" || application.status === "rejected")
    return { ok: false, reason: "application_inactive" };
  return {
    ok: true,
    applicationId: application.id,
    accountId: input.accountId,
    party: application.party,
  };
}

/** Shared persistence operations for user and application notification flows. */
export async function listNotificationRows(input: {
  accountId?: string | null;
  applicationId?: string | null;
  wildcard?: boolean;
  limit?: number;
  offset?: number;
}) {
  return prisma.notification.findMany({
    where: {
      ...(input.accountId ? { accountId: input.accountId } : {}),
      ...(input.applicationId !== undefined && !input.wildcard
        ? { applicationId: input.applicationId }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    ...(input.limit !== undefined ? { take: input.limit } : {}),
    ...(input.offset !== undefined ? { skip: input.offset } : {}),
  });
}

/** Creates a notification through the shared persistence operation. */
export async function createNotificationRow(
  data: Prisma.NotificationUncheckedCreateInput,
) {
  return prisma.notification.create({ data });
}

/** Reads one notification constrained by the supplied account and application scope. */
export async function findNotificationRow(input: {
  id: string;
  accountId: string;
  applicationId?: string | null;
}) {
  return prisma.notification.findFirst({
    where: {
      id: input.id,
      accountId: input.accountId,
      ...(input.applicationId !== undefined
        ? { applicationId: input.applicationId }
        : {}),
    },
  });
}

/** Marks a notification read within the supplied scope. */
export async function markNotificationRowRead(input: {
  id: string;
  accountId: string;
  applicationId?: string | null;
}) {
  return prisma.notification.updateMany({
    where: {
      id: input.id,
      accountId: input.accountId,
      ...(input.applicationId !== undefined
        ? { applicationId: input.applicationId }
        : {}),
    },
    data: { read: true },
  });
}

/** Deletes a notification within the supplied scope. */
export async function deleteNotificationRow(input: {
  id: string;
  accountId: string;
  applicationId?: string | null;
}) {
  return prisma.notification.deleteMany({
    where: {
      id: input.id,
      accountId: input.accountId,
      ...(input.applicationId !== undefined
        ? { applicationId: input.applicationId }
        : {}),
    },
  });
}

/** Counts notification rows within the supplied account/application scope. */
export async function countNotificationRows(input: {
  accountId?: string | null;
  applicationId?: string | null;
  wildcard?: boolean;
}) {
  return prisma.notification.count({
    where: {
      ...(input.accountId ? { accountId: input.accountId } : {}),
      ...(input.applicationId !== undefined && !input.wildcard
        ? { applicationId: input.applicationId }
        : {}),
    },
  });
}
