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
      { childAccountId: input.assetRef },
      { childApplicationId: input.assetRef },
      { childConnectionId: input.assetRef },
    ] },
    select: { id: true, childAccountId: true, childApplicationId: true, childConnectionId: true },
  });
  if (!resolved) return null;
  const logicalId = resolved.childAccountId ?? resolved.childApplicationId ?? resolved.childConnectionId ?? resolved.id;
  const assetType = resolved.childAccountId
    ? 'account'
    : resolved.childApplicationId
      ? 'application'
      : resolved.childConnectionId
        ? 'connection'
        : null;
  if (!assetType) return null;
  const childWhere = assetType === 'account'
    ? { childAccountId: logicalId }
    : assetType === 'application'
      ? { childApplicationId: logicalId }
      : { childConnectionId: logicalId };
  const rows = await prisma.asset.findMany({
    where: childWhere,
    select: { id: true },
  });
  if (!rows.length) return null;
  if (!input.rootMode) {
    const membership = await prisma.member.findFirst({ where: { accountId: input.accountId }, select: { id: true } });
    if (!membership) return null;
  }
  const accessType = assetType === 'account' ? 'acc_in_acc' : assetType === 'application' ? 'app_in_acc' : 'conn_in_acc';
  const asset = await resolveAssetName(logicalId, accessType);
  return { assetId: logicalId, rowIds: rows.map((row) => row.id), accessType, assetName: asset.name };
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
