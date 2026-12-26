import { checkGrantedPermissions, checkPermissions, getAccountPermission, getCurrentAccountPermission } from '@/services/user';
import { notFound } from 'next/navigation';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import prisma from '@neup/core/database/prisma';
import {
  hasAnyPermission,
  PROFILE_DISPLAY_PERMISSION_GROUPS,
} from '@/inapp/permissions/profile-permissions';

/**
 * ::neup.documentation::profile-permissions-module
 * ::title Profile Permission Helpers
 *
 * Centralizes profile-section permission groups and authorization helpers.
 *
 * ::public
 *
 * Use this module to check whether the current or selected account may access profile sections such as display, legal, contact, and KYC data.
 *
 * ::public end
 *
 * ::private
 *
 * These helpers normalize canonical self, managed, and root permission variants and intentionally use `notFound()` for UI-gated authorization failures.
 *
 * ::private end
 *
 * ::end
 */
export async function assertHasAnyPermission(
  requiredPermissions: readonly string[],
  accountId?: string,
): Promise<void> {
  /**
   * ::neup.documentation::profile-permissions-assert-has-any-permission
   * ::function assertHasAnyPermission(requiredPermissions, accountId)
   *
   * Throws a `notFound()` navigation result when the account lacks the required profile permissions.
   *
   * ::public
   *
   * Use this in server-rendered profile screens that should disappear rather than show an explicit authorization error.
   *
   * ::public end
   *
   * ::private
   *
   * The helper checks either a supplied account ID or the current selected-account context.
   *
   * ::private end
   *
   * ::end
   */
  const grantedPermissions = accountId
    ? await getAccountPermission(accountId)
    : await getCurrentAccountPermission();
  if (!hasAnyPermission(grantedPermissions, requiredPermissions)) {
    notFound();
  }
}

export async function hasSelectedAccountAnyPermission(
  targetAccountId: string,
  requiredPermissions: readonly string[],
): Promise<boolean> {
  /**
   * ::neup.documentation::profile-permissions-has-selected-account-any-permission
   * ::function hasSelectedAccountAnyPermission(targetAccountId, requiredPermissions)
   *
   * Checks whether the current selector context may access the target account with any required permission.
   *
   * ::public
   *
   * This helper distinguishes self access from delegated managed-account access automatically.
   *
   * ::public end
   *
   * ::private
   *
   * Managed-account checks use grant-specific permission evaluation; self checks use direct permission checks.
   *
   * ::private end
   *
   * ::end
   */
  if (!requiredPermissions.length) return true;

  const { personalAccountId, activeAccountId, isSelf } = await getAccountSelectorContext();
  if (!personalAccountId) return false;

  if (isSelf && activeAccountId === personalAccountId && targetAccountId === personalAccountId) return true;

  if (targetAccountId === personalAccountId) {
    return checkPermissions(requiredPermissions, personalAccountId);
  }

  const results = await Promise.all(
    requiredPermissions.map((permission) =>
      checkGrantedPermissions([permission], personalAccountId, targetAccountId)
    )
  );

  return results.some(Boolean);
}

export async function assertHasSelectedAccountAnyPermission(
  targetAccountId: string,
  requiredPermissions: readonly string[],
): Promise<void> {
  const canAccess = await hasSelectedAccountAnyPermission(targetAccountId, requiredPermissions);
  if (!canAccess) {
    notFound();
  }
}

export async function hasProfileDisplayPermission(
  targetAccountId: string,
  action: 'view' | 'update',
): Promise<boolean> {
  /**
   * ::neup.documentation::profile-permissions-has-profile-display-permission
   * ::function hasProfileDisplayPermission(targetAccountId, action)
   *
   * Checks whether the current selector context may view or update display-profile data for one account.
   *
   * ::public
   *
   * The helper resolves the correct self, managed, and root permission variant for the requested action.
   *
   * ::public end
   *
   * ::private
   *
   * Root access is evaluated separately from managed-profile access so a root user can pass without an explicit grant on the target account.
   *
   * ::private end
   *
   * ::end
   */
  const { personalAccountId } = await getAccountSelectorContext();
  if (!personalAccountId) return false;

  if (targetAccountId === personalAccountId) {
    if (action === 'view') return true;
    const selfPermission = PROFILE_DISPLAY_PERMISSION_GROUPS.self[1];
    return checkPermissions([selfPermission], personalAccountId);
  }

  if (action === 'view') {
    const accountAccess = await prisma.access.findFirst({
      where: {
        memberAccountId: personalAccountId,
        status: 'active',
        OR: [
          { parentAccountId: targetAccountId },
          { assetAccountId: targetAccountId },
        ],
        role: { appId: 'neup.account' },
      },
      select: { id: true },
    });

    return Boolean(accountAccess);
  }

  const managedPermission = PROFILE_DISPLAY_PERMISSION_GROUPS.managed[1];
  const rootPermission = PROFILE_DISPLAY_PERMISSION_GROUPS.root[1];
  if (targetAccountId === personalAccountId) {
    return true;
  }

  const [canManageTarget, canRootAccess] = await Promise.all([
    checkGrantedPermissions([managedPermission], personalAccountId, targetAccountId),
    checkPermissions([rootPermission], personalAccountId),
  ]);

  return canManageTarget || canRootAccess;
}

export async function assertHasProfileDisplayPermission(
  targetAccountId: string,
  action: 'view' | 'update',
): Promise<void> {
  const canAccess = await hasProfileDisplayPermission(targetAccountId, action);
  if (!canAccess) {
    notFound();
  }
}
