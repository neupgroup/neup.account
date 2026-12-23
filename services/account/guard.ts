'use server';

import { redirect } from 'next/navigation';
import { getSessionCookies } from '@/services/auth/session-cookies';
import { getActiveSession } from '@/services/account/verify';

type RequireValidSessionOptions = {
  redirectTo?: string;
  allowGuest?: boolean;
};

// Server-side auth guard for protected pages/layouts.
// Redirects immediately when the active session is missing/invalid.
export async function requireValidSession(
  options: RequireValidSessionOptions = {},
) {
  const redirectTo = options.redirectTo ?? '/auth/start';
  const allowGuest = options.allowGuest ?? false;

  // Guest mode comes from the verified auth token; a separate cookie is not trusted.
  const { allAccounts } = await getSessionCookies();
  const tokenFlagGuest = Boolean(allAccounts[0]?.guest);

  // Validate session against DB, including expected guest-vs-non-guest mode.
  const session = await getActiveSession({
    expectedGuest: tokenFlagGuest,
  });

  if (!session || (!allowGuest && tokenFlagGuest)) {
    redirect(redirectTo);
  }

  return session;
}
