import { NextRequest, NextResponse } from 'next/server';
import { assignRoleToAccount } from '@/services/roles/assign-me';
import { getRequestAuthToken } from '@/services/auth/request-auth';

export const dynamic = 'force-dynamic';

/** Extracts the supported token headers before calling the role domain service. */
function readRoleAssignmentToken(request: NextRequest): string | null {
  const explicitToken = request.headers.get('x-auth')?.trim();
  if (explicitToken) return explicitToken;

  const authorization = request.headers.get('authorization') ?? '';
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() === 'bearer' && token?.trim()) return token.trim();

  const tokenKey = request.headers.get('x-token-key')?.trim();
  return tokenKey || getRequestAuthToken(request);
}

/** Converts the route query and headers into normalized service input. */
async function handle(request: NextRequest) {
  const result = await assignRoleToAccount({
    appId: (request.nextUrl.searchParams.get('application') ?? '').trim(),
    roleReference: (request.nextUrl.searchParams.get('role') ?? '').trim(),
    authToken: readRoleAssignmentToken(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
