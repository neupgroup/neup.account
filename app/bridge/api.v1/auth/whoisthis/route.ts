import { NextRequest, NextResponse } from 'next/server';
import { handleWhoIsThis, handleWhoIsThisOptions } from '@/services/auth/whoisthis';

export const dynamic = 'force-dynamic';

/** Handles the registered-origin preflight for whoisthis. */
export async function OPTIONS(request: NextRequest) {
  return handleWhoIsThisOptions(request);
}

/** Resolves identity using the request's app-scoped or first-party session. */
export async function GET(request: NextRequest) {
  return handleWhoIsThis(request);
}

/** Rejects unsupported methods using the endpoint's standard error shape. */
export async function POST() {
  return NextResponse.json({ success: false, error: 'method_not_allowed' }, { status: 405 });
}
