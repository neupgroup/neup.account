import prisma from '@neup/core/database/prisma';
import type { Prisma } from '@/prisma/client';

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
      ...(input.applicationId !== undefined && !input.wildcard ? { applicationId: input.applicationId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    ...(input.limit !== undefined ? { take: input.limit } : {}),
    ...(input.offset !== undefined ? { skip: input.offset } : {}),
  });
}

/** Creates a notification through the shared persistence operation. */
export async function createNotificationRow(data: Prisma.NotificationUncheckedCreateInput) {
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
      ...(input.applicationId !== undefined ? { applicationId: input.applicationId } : {}),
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
      ...(input.applicationId !== undefined ? { applicationId: input.applicationId } : {}),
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
      ...(input.applicationId !== undefined ? { applicationId: input.applicationId } : {}),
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
      ...(input.applicationId !== undefined && !input.wildcard ? { applicationId: input.applicationId } : {}),
    },
  });
}
