import { NextRequest, NextResponse } from 'next/server';
import { handleAuthzRoleWebhook } from '@/services/bridge/authz-role-webhook';

export const dynamic = 'force-dynamic';

/** Delegates authenticated role synchronization to the service layer. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleAuthzRoleWebhook(request);
}
