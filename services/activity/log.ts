import 'server-only';

import prisma from '@neup/core/database/prisma';
import { logError } from '@/services/error-logger';

export type ActivityDetail = Record<string, string>;

/** Persist one activity entry for an account. */
export async function logActivity(
  targetAccountId: string,
  action: string,
  status: 'Success' | 'Failed' | 'Pending' | 'Alert',
  ipAddress?: string,
  actorAccountId?: string,
  geolocation?: string,
  details?: ActivityDetail[],
): Promise<void> {
  const normalizedTargetAccountId = targetAccountId.trim();
  const normalizedAction = action.trim().slice(0, 500);
  if (!normalizedTargetAccountId || !normalizedAction) return;

  try {
    await prisma.activity.create({
      data: {
        targetAccountId: normalizedTargetAccountId,
        actorAccountId: actorAccountId?.trim() || normalizedTargetAccountId,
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
