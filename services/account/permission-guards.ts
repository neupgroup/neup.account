import { notFound } from "next/navigation";
import {
  getAccountPermission,
  getCurrentAccountPermission,
} from "@/services/user";
import { hasAnyPermission } from "@/inapp/permissions/profile-permissions";
import { getAccountSelectorContext } from "@/services/account/accountSelector";
import { getActiveSession } from "@/services/account/verify";

/** Checks delegated permissions for managed accounts and skips permission lookups for self-scoped account settings. */
export async function requireAnyPermission404(
  requiredPermissions: readonly string[],
  accountId?: string,
): Promise<void> {
  if (!requiredPermissions.length) return;

  const session = await getActiveSession();
  if (!session) notFound();

  const securityPermissions = requiredPermissions.filter((name) =>
    name.startsWith("neup_account.security."),
  );
  const personalPermissions = requiredPermissions.filter(
    (name) =>
      name.startsWith("neup_account.data.") ||
      name === "access.connection.view.self",
  );
  const selfScopedPermissions = [
    ...securityPermissions,
    ...personalPermissions,
  ];
  if (selfScopedPermissions.length === requiredPermissions.length) {
    const { activeAccountId, isSelf } = await getAccountSelectorContext(
      accountId,
      session.accountId,
    );
    if (!activeAccountId || (accountId && activeAccountId !== accountId))
      notFound();
    if (isSelf) return;
  }

  const grantedPermissions = accountId
    ? selfScopedPermissions.length === requiredPermissions.length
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
  const { personalAccountId, activeAccountId, isSelf } =
    await getAccountSelectorContext(undefined, session.accountId);
  if (!personalAccountId || !isSelf || activeAccountId !== personalAccountId)
    notFound();
}
