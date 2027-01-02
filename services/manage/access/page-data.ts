"use server";

import prisma from "@neup/core/database/prisma";

/** Check whether an account access invitation is pending. */
export async function hasPendingDirectAccessInvitation(
  senderAccountId: string,
  recipientAccountId: string,
) {
  const row = await prisma.request.findFirst({
    where: {
      action: "access_invitation",
      senderId: senderAccountId,
      recipientId: recipientAccountId,
      status: "pending",
    },
    select: { id: true },
  });
  return Boolean(row);
}

/** Read the source application's name for the shared-permission notice. */
export async function getSharedPermissionSourceName(sourceId: string) {
  const source = await prisma.application.findUnique({
    where: { id: sourceId },
    select: { name: true },
  });
  return source?.name ?? null;
}

/** Check whether an account has a pending application-change request. */
export async function hasPendingApplicationChange(senderAccountId: string) {
  const request = await prisma.request.findFirst({
    where: {
      action: "applicationChange",
      status: "pending",
      senderId: senderAccountId,
    },
    select: { id: true },
  });
  return Boolean(request);
}
