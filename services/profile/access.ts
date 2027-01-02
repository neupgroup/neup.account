"use server";

import { getActiveSession } from "@/services/account/verify";
import { getAccountPermission } from "@/services/user";
import {
  PROFILE_READ_PERMISSION,
  hasAnyPermission,
} from "@/inapp/permissions/profile-permissions";

/** Resolves the authenticated session and profile read authorization for a bridge request. */
export async function getSignedProfileAccess(authToken: string | null) {
  const session = await getActiveSession({ authToken });
  if (!session)
    return { status: 401 as const, accountId: null, allowed: false };

  const permissions = await getAccountPermission();
  return {
    status: 200 as const,
    accountId: session.accountId,
    allowed: hasAnyPermission(permissions, [PROFILE_READ_PERMISSION]),
  };
}

/** Resolves whether the current session may read public profile details. */
export async function canReadPublicProfile() {
  const permissions = await getAccountPermission();
  return hasAnyPermission(permissions, [PROFILE_READ_PERMISSION]);
}
