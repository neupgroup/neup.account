"use server";

// Provides read/write access to the auth cookie.
// The cookie stores a single signed JWT (RS256) representing the current account.
// No account switching — one account per browser session.
//
// Guest accounts have guest: 1 in the payload (and no nid).
// Permanent accounts have a nid.

import { cookieProvider } from "@neup/core/providers/cookies";
import { headers } from "next/headers";
import type { StoredAccount } from "@/services/account/session";
import { getActiveSession } from "@/services/account/verify";
import { verifyActiveSession } from "@/services/auth/verify";
import { getContextAuthToken } from "@/services/auth/request-auth-context";
import {
  clearSessionCookies,
  setStoredAccountsCookie,
} from "@/services/auth/session-cookies";
import {
  verifyAccountToken,
  type AccountTokenPayload,
} from "@/services/auth/account-token";

const COOKIE_NAME = "auth";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function payloadToStoredAccount(p: AccountTokenPayload): StoredAccount {
  return {
    aid: p.aid,
    sid: p.sid,
    skey: p.skey,
    def: 1,
    ...(p.nid ? { nid: p.nid } : {}),
    guest: p.guest,
  };
}

/** Resolves the token attached to this server request before falling back to its cookie. */
async function getCurrentAccountToken(): Promise<string | null> {
  const requestHeaders = await headers().catch(() => null);
  const forwardedToken = requestHeaders?.get("x-auth-token")?.trim();
  const rawToken =
    getContextAuthToken() ||
    forwardedToken ||
    (await cookieProvider.getCookie(COOKIE_NAME));
  return rawToken?.trim() || null;
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

/**
 * Reads the current account token and verifies its backing database session.
 * Returns null when the token or session is missing, expired, or invalid.
 */
export async function getAccount(): Promise<StoredAccount | null> {
  const raw = await getCurrentAccountToken();
  if (!raw) return null;

  const payload = await verifyAccountToken(raw);
  if (!payload) return null;

  const session = await getActiveSession({ authToken: raw });
  if (
    !session ||
    session.accountId !== payload.aid ||
    session.sessionId !== payload.sid
  )
    return null;

  return payloadToStoredAccount(payload);
}

/**
 * Returns the current account ID, or null if not set.
 */
export async function getActiveAccountId(): Promise<string | null> {
  const account = await getAccount();
  return account?.aid ?? null;
}

export async function getManagedAccountId(): Promise<string | null> {
  return null;
}

export async function getEffectiveAccountId(): Promise<string | null> {
  return getActiveAccountId();
}

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

/**
 * Sets the current account in auth as a signed JWT.
 * Replaces any existing account — no array, no switching.
 * Pass nid = '' for guest accounts.
 */
export async function setAccount(
  aid: string,
  sid: string,
  skey: string,
  nid: string,
): Promise<void> {
  const normalizedAid = aid.trim();
  const normalizedSid = sid.trim();
  const normalizedSkey = skey.trim();
  const normalizedNid = nid.trim();
  const isGuest = !normalizedNid;
  const session = await verifyActiveSession({
    accountId: normalizedAid,
    sessionId: normalizedSid,
    sessionKey: normalizedSkey,
  });
  if (!session.valid)
    throw new Error("Cannot set an account cookie for an invalid session.");

  await setStoredAccountsCookie([
    {
      aid: normalizedAid,
      sid: normalizedSid,
      skey: normalizedSkey,
      nid: isGuest ? undefined : normalizedNid,
      guest: isGuest ? 1 : undefined,
      def: 1,
    },
  ]);
}

/**
 * Clears the auth cookie.
 */
export async function clearAccount(): Promise<void> {
  await clearSessionCookies();
}

// ---------------------------------------------------------------------------
// Legacy compat — keep addAccount as an alias for setAccount
// so existing callers don't break immediately
// ---------------------------------------------------------------------------

export async function addAccount(
  aid: string,
  sid: string,
  skey: string,
  nid: string,
): Promise<void> {
  return setAccount(aid, sid, skey, nid);
}

/**
 * Returns the current account as a single-element array.
 * Legacy compat for callers that expect getAccounts() → StoredAccount[].
 */
export async function getAccounts(): Promise<StoredAccount[]> {
  const account = await getAccount();
  return account ? [account] : [];
}
