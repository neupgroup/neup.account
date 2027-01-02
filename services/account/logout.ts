"use server";

import { headers } from "next/headers";
import { clearSessionCookies } from "@/services/auth/session-cookies";
import { logActivity } from "@/services/activity/log";
import { logError } from "@/services/error-logger";
import { expireSession } from "@/services/auth/session";
import { getActiveSession } from "@/services/account/verify";
import { getAccount, addAccount } from "@/services/account/accounts";
import { rotateGuestAccountOnLogout as rotateGuestAccount } from "@/services/auth/guestAccount";
import { activityAction } from "@/services/activity/format";

/** Ends the authenticated session and starts a fresh anonymous session for the browser. */
export async function logoutActiveSession(): Promise<void> {
  const session = await getActiveSession();
  if (!session) {
    await clearSessionCookies();
    return;
  }

  const activeAccount = await getAccount();
  const headersList = await headers();
  const ipAddress = headersList.get("x-forwarded-for") || "Unknown IP";
  const userAgent = headersList.get("user-agent") || "Unknown";
  let replacementSessionCreated = false;

  try {
    const replacement = await rotateGuestAccount({
      activeAccount,
      ipAddress,
      userAgent,
    });
    await addAccount(
      replacement.accountId,
      replacement.sessionId,
      replacement.sessionKey,
      "",
    );
    replacementSessionCreated = true;
  } catch (error) {
    await logError("auth", error, "logoutActiveSession:createGuestSession");
  }

  try {
    const expireResult = await expireSession({
      aid: session.accountId,
      sid: session.sessionId,
      skey: session.sessionKey,
    });

    if (!expireResult.success) {
      await logError(
        "auth",
        expireResult.error || "Unknown error",
        "logoutActiveSession:expireSession",
      );
    } else {
      await logActivity(
        session.accountId,
        activityAction.logout(),
        "Success",
        ipAddress,
      );
    }
  } catch (error) {
    await logError("database", error, "logoutActiveSession:expireSession");
  }

  if (!replacementSessionCreated) {
    await clearSessionCookies();
  }
}
