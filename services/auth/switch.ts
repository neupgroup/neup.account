'use server';

import prisma from '@neup/core/database/prisma';
import { logError } from '@/services/error-logger';
import { getPersonalAccountId } from '@/services/account/verify';
import { revalidatePath } from 'next/cache';
import { cleanupExpiredAccessModel } from '@/services/access-model';
import { logActivity } from '@/services/log-actions';
import { activityAction } from '@/services/activity-action';

/**
 * Validates access to any account the current user has been granted access to.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToAccount(targetAccountId: string): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId) return { success: false, error: 'Not authenticated.' };

  try {
    await cleanupExpiredAccessModel();

    // Verify the target through the account asset referenced by the grant.
    const grant = await prisma.access.findFirst({
      where: {
        memberAccountId: personalAccountId,
        assetAccountId: targetAccountId,
        status: 'active',
      },
      select: { id: true },
    });
    if (!grant) return { success: false, error: 'No access found for this account.' };

    await logActivity(personalAccountId, activityAction.accountSwitch(), 'Success', undefined, personalAccountId, undefined, [{ targetAccountId }]);
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    await logError('auth', error, `switchToAccount:${targetAccountId}`);
    return { success: false, error: 'Failed to switch account.' };
  }
}

/**
 * Validates access to a brand account owned by the current user.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToBrand(brandId: string): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId) return { success: false, error: 'Not authenticated.' };

  try {
    await cleanupExpiredAccessModel();

    const [brand, grant] = await Promise.all([
      prisma.account.findFirst({
        where: { id: brandId, accountType: 'brand' },
        select: { id: true },
      }),
      prisma.access.findFirst({
        where: {
          memberAccountId: personalAccountId,
          assetAccountId: brandId,
          status: 'active',
        },
        select: { id: true },
      }),
    ]);
    if (!brand || !grant) return { success: false, error: 'Account not found or not accessible.' };

    await logActivity(personalAccountId, activityAction.accountSwitch(), 'Success', undefined, personalAccountId, undefined, [{ targetAccountId: brandId }]);
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    await logError('auth', error, `switchToBrand:${brandId}`);
    return { success: false, error: 'Failed to switch to brand account.' };
  }
}

/**
 * Validates access to a dependent account owned by the current user.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToDependent(dependentId: string): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId) return { success: false, error: 'Not authenticated.' };

  try {
    await cleanupExpiredAccessModel();

    const [dependent, grant] = await Promise.all([
      prisma.account.findFirst({
        where: { id: dependentId, accountType: 'dependent' },
        select: { id: true },
      }),
      prisma.access.findFirst({
        where: {
          memberAccountId: personalAccountId,
          assetAccountId: dependentId,
          status: 'active',
        },
        select: { id: true },
      }),
    ]);
    if (!dependent || !grant) return { success: false, error: 'Dependent account not found or not accessible.' };

    await logActivity(personalAccountId, activityAction.accountSwitch(), 'Success', undefined, personalAccountId, undefined, [{ targetAccountId: dependentId }]);
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    await logError('auth', error, `switchToDependent:${dependentId}`);
    return { success: false, error: 'Failed to switch to dependent account.' };
  }
}

/**
 * Selected-account state is URL-driven on the client.
 */
export async function switchToPersonal(): Promise<void> {
  revalidatePath('/');
}
