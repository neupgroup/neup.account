import 'server-only';

import prisma from '@neup/core/database/prisma';
import { logError } from '@neup/logica/logger/files';

export type ActivityDetail = Record<string, string>;

/** Persist one activity entry for an account or application. */
export async function logActivity(
  memberId: string,
  action: string,
  status: 'Success' | 'Failed' | 'Pending' | 'Alert',
  ipAddress?: string,
  actorAccountId?: string,
  geolocation?: string,
  details?: ActivityDetail[],
): Promise<void> {
  const normalizedMemberId = memberId.trim();
  const normalizedAction = action.trim().slice(0, 500);
  if (!normalizedMemberId || !normalizedAction) return;

  try {
    await prisma.activity.create({
      data: {
        memberId: normalizedMemberId,
        actorAccountId: actorAccountId?.trim() || normalizedMemberId,
        action: normalizedAction,
        details,
        status,
        ip: ipAddress?.trim().slice(0, 128) || 'Unknown IP',
        timestamp: new Date(),
        geolocation: geolocation?.trim().slice(0, 128) || undefined,
      },
    });
  } catch (error) {
    await logError('database', error, 'logActivity:create');
  }
}
