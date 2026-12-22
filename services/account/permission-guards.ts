import { notFound } from 'next/navigation';
import { getAccountPermission, getCurrentAccountPermission } from '@/services/user';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { permission } from '@neup/logica/permission';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { SECURITY_HUB_PERMISSIONS } from '@/inapp/permissions/security-permissions';

const helperPermissions = [
  permission('root.account.view', 'for_individual', 'helper'),
  permission('profile.display.view.self', 'for_individual', 'helper'),
  permission('profile.display.view.managed', 'for_individual', 'helper'),
  permission('profile.display.view.root', 'for_individual', 'helper'),
  ...SECURITY_HUB_PERMISSIONS.map((securityPermission) => permission(securityPermission, 'for_individual', 'helper')),
];

/** Checks a permission group, while restricting the personal security actions to the signed-in owner account. */
export async function requireAnyPermission404(
  requiredPermissions: readonly string[],
  accountId?: string,
): Promise<void> {
  if (!requiredPermissions.length) return;

  const securityPermissions = requiredPermissions.filter((name) => name.startsWith('neup_account.security.'));
  if (securityPermissions.length === requiredPermissions.length) {
    const { activeAccountId } = await getAccountSelectorContext(accountId);
    if (!activeAccountId || (accountId && activeAccountId !== accountId)) notFound();
  }

  const grantedPermissions = accountId
    ? securityPermissions.length === requiredPermissions.length
      ? await getCurrentAccountPermission(accountId)
      : await getAccountPermission(accountId)
    : await getCurrentAccountPermission();

  if (!hasAnyPermission(grantedPermissions, requiredPermissions)) {
    notFound();
  }
}

/** Hides personal data controls from accounts acting on behalf of another account. */
export async function requirePersonalAccount404(): Promise<void> {
  const { personalAccountId, activeAccountId, isSelf } = await getAccountSelectorContext();
  if (!personalAccountId || !isSelf || activeAccountId !== personalAccountId) notFound();
}
