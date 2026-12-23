'use server';

import { redirect } from 'next/navigation';
import { getActiveSession, type Session } from '@/services/account/verify';

export type SessionCheckFailure = {
  status: false;
  error: {
    code: 'auth_invalid';
    description: string;
  };
};

/** Validate an auth token against its signature and active database session. */
export async function isSessionValid(authToken: string | null | undefined): Promise<boolean> {
  if (!authToken?.trim()) return false;
  return Boolean(await getActiveSession({ authToken: authToken.trim() }));
}

/** Return the authenticated app session or redirect to the app sign-in flow. */
export async function authenticateAppSession(
  authToken?: string | null,
  redirectTo = '/auth/start',
): Promise<Session> {
  const session = await getActiveSession(authToken ? { authToken } : {});
  if (!session) redirect(redirectTo);
  return session;
}

/** Format an authentication failure for service result payloads. */
export async function invalidSessionResult(): Promise<SessionCheckFailure> {
  return {
    status: false,
    error: {
      code: 'auth_invalid',
      description: 'The authentication session is missing, expired, or invalid.',
    },
  };
}
