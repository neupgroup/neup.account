"use server";

import {
  clearSessionCookies,
  getSessionCookies,
} from "@/services/auth/session-cookies";
import prisma from "@neup/core/database/prisma";
import { makeNotification } from "@/services/notifications";
import { getActiveSession } from "@/services/account/verify";

/** Logs out only the session that authenticated this server action. */
export async function logoutStoredSession(
  sessionId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const activeSession = await getActiveSession();
    if (!activeSession || activeSession.sessionId !== sessionId) {
      return {
        success: false,
        error: "The requested session is not the authenticated session.",
      };
    }

    await prisma.authnSession.update({
      where: { id: sessionId },
      data: { validTill: new Date() },
    });

    await clearSessionCookies();

    await makeNotification({
      recipient_id: activeSession.accountId,
      action: "informative.logout",
      message: "A session was logged out.",
    });

    return { success: true };
  } catch {
    return { success: false, error: "An unexpected error occurred." };
  }
}

export async function removeStoredAccount(
  accountId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { accountId: activeAccountId } = await getSessionCookies();
    if (!activeAccountId || accountId !== activeAccountId) {
      return {
        success: false,
        error: "The requested account is not stored in this session.",
      };
    }
    await clearSessionCookies();
    return { success: true };
  } catch {
    return { success: false, error: "Failed to remove account from device." };
  }
}
