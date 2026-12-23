import { NextRequest } from 'next/server';
import { handleSilentWhoIsThis } from '@/services/auth/silent-whoisthis';

export const dynamic = 'force-dynamic';

/** Handles the silent SSO iframe identity request. */
export async function GET(request: NextRequest): Promise<Response> {
  return handleSilentWhoIsThis(request);
}
