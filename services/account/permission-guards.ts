import { notFound } from 'next/navigation';
import { getAccountPermission, getCurrentAccountPermission } from '@/services/user';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { getActiveSession } from '@/services/account/verify';

/** Checks a permission group, while restricting the personal security actions to the signed-in owner account. */
export async function requireAnyPermission404(
  requiredPermissions: readonly string[],
  accountId?: string,
): Promise<void> {
  if (!requiredPermissions.length) return;

  const session = await getActiveSession();
  if (!session) notFound();

  const securityPermissions = requiredPermissions.filter((name) => name.startsWith('neup_account.security.'));
  if (securityPermissions.length === requiredPermissions.length) {
    const { activeAccountId } = await getAccountSelectorContext(accountId, session.accountId);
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
  const session = await getActiveSession();
  if (!session) notFound();
  const { personalAccountId, activeAccountId, isSelf } = await getAccountSelectorContext(
    undefined,
    session.accountId,
  );
  if (!personalAccountId || !isSelf || activeAccountId !== personalAccountId) notFound();
}
