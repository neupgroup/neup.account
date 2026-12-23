'use server';

import prisma from '@neup/core/database/prisma';
import { resolveAssetName } from '@/services/manage/access/asset-resolvers';

/** Check whether an access invitation is pending and is not attached to a portfolio. */
export async function hasPendingDirectAccessInvitation(senderAccountId: string, recipientAccountId: string) {
  const rows = await prisma.request.findMany({
    where: { action: 'access_invitation', senderId: senderAccountId, recipientId: recipientAccountId, status: 'pending' },
    select: { data: true },
  });
  return rows.some((row) => !(row.data as Record<string, unknown> | null)?.parentPortfolioId);
}

/** Resolve the shared asset rows and access visibility for an asset members page. */
export async function getTeamAssetPageData(input: { assetRef: string; accountId: string; rootMode: boolean }) {
  const resolved = await prisma.asset.findFirst({
    where: { OR: [
      { id: input.assetRef },
      { member_account_id: input.assetRef },
      { access_application_id: input.assetRef },
      { member_connection_id: input.assetRef },
    ] },
    select: { id: true, member_account_id: true, access_application_id: true, member_connection_id: true, access_type: true },
  });
  if (!resolved) return null;
  const logicalId = resolved.member_account_id ?? resolved.access_application_id ?? resolved.member_connection_id ?? resolved.id;
  const rows = await prisma.asset.findMany({
    where: {
      OR: [{ member_account_id: logicalId }, { access_application_id: logicalId }, { member_connection_id: logicalId }],
      access_type: resolved.access_type,
    },
    select: { id: true },
  });
  if (!rows.length) return null;
  if (!input.rootMode) {
    const membership = await prisma.member.findFirst({ where: { memberAccountId: input.accountId }, select: { id: true } });
    if (!membership) return null;
  }
  const asset = await resolveAssetName(logicalId, resolved.access_type);
  return { assetId: logicalId, rowIds: rows.map((row) => row.id), accessType: resolved.access_type, assetName: asset.name };
}

/** Read the source application's name for the shared-permission notice. */
export async function getSharedPermissionSourceName(sourceId: string) {
  const source = await prisma.application.findUnique({ where: { id: sourceId }, select: { name: true } });
  return source?.name ?? null;
}

/** Check whether an account has a pending application-change request. */
export async function hasPendingApplicationChange(senderAccountId: string) {
  const request = await prisma.request.findFirst({
    where: { action: 'applicationChange', status: 'pending', senderId: senderAccountId },
    select: { id: true },
  });
  return Boolean(request);
}
