
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@neup/core/database/prisma';
import { validateAuthSession } from '@/services/auth/session';
import { getAccountPermission, getGrantedAccountPermission, getUserProfile } from '@/services/user';
import { hasAnyPermission, PROFILE_READ_PERMISSION } from '@/inapp/permissions/profile-permissions';
import { permission } from '@neup/logica/permission';
import { normalizeApplicationId } from '@/services/applications/identifiers';

const routePermissions = [
  permission(PROFILE_READ_PERMISSION, 'for_individual', 'api'),
  permission('profile.display.view.self', 'for_individual', 'api'),
  permission('profile.display.view.managed', 'for_individual', 'api'),
  permission('profile.display.view.root', 'for_individual', 'api'),
];

export const dynamic = 'force-dynamic';

/**
 * GET /api.v1/profile
 * Retrieves user profile information based on authentication.
 * Supports header-based session authentication and tempToken-based authentication.
 */
export async function GET(request: NextRequest) {
  let parsedBody: Record<string, unknown> | undefined;
  try {
    if (request.headers.get('content-type')?.includes('application/json')) {
      const body: unknown = await request.json();
      if (body && typeof body === 'object' && !Array.isArray(body)) parsedBody = body as Record<string, unknown>;
    }
  } catch {
    parsedBody = undefined;
  }

  const searchParams = request.nextUrl.searchParams;
  const tempToken = searchParams.get('tempToken')?.trim();
  const appId = normalizeApplicationId(
    searchParams.get('appId') ?? searchParams.get('AppId') ?? searchParams.get('appid') ?? searchParams.get('app_id') ?? searchParams.get('app-id'),
  );
  let authenticatedAccountId: string | null = null;

  if (tempToken && appId) {
    const authRequest = await prisma.authnRequest.findUnique({
      where: { id: tempToken },
      select: { type: true, status: true, expiresAt: true, accountId: true, data: true },
    });
    const requestData = authRequest?.data && typeof authRequest.data === 'object'
      ? authRequest.data as Record<string, unknown>
      : null;
    if (
      authRequest?.type === 'bridge_grant' &&
      authRequest.status === 'pending' &&
      authRequest.expiresAt > new Date() &&
      authRequest.accountId &&
      requestData?.appId === appId
    ) authenticatedAccountId = authRequest.accountId;
  }

  if (!authenticatedAccountId) {
    const aid = request.headers.get('aid')?.trim();
    const sid = request.headers.get('sid')?.trim();
    const skey = request.headers.get('skey')?.trim();
    if (aid && sid && skey) {
      const session = await validateAuthSession({ aid, sid, skey });
      if (session.status === 'valid') authenticatedAccountId = aid;
    }
  }

  if (!authenticatedAccountId) return NextResponse.json({ success: false, error: 'invalid_session' }, { status: 401 });

  const requestedAid = typeof parsedBody?.aid === 'string' ? parsedBody.aid.trim() : searchParams.get('aid')?.trim();
  const requestedNeupId = typeof parsedBody?.neupid === 'string'
    ? parsedBody.neupid.trim().toLowerCase()
    : searchParams.get('neupid')?.trim().toLowerCase();
  let targetAccountId = requestedAid || authenticatedAccountId;

  if (!requestedAid && requestedNeupId) {
    const neupId = await prisma.neupId.findUnique({ where: { id: requestedNeupId }, select: { accountId: true } });
    if (!neupId) return NextResponse.json({ success: false, error: 'user_not_found' }, { status: 404 });
    targetAccountId = neupId.accountId;
  }

  const [rootPermissions, scopedPermissions] = await Promise.all([
    getAccountPermission(authenticatedAccountId),
    targetAccountId === authenticatedAccountId
      ? getAccountPermission(authenticatedAccountId)
      : getGrantedAccountPermission(authenticatedAccountId, targetAccountId),
  ]);
  const permissions = Array.from(new Set([...rootPermissions, ...scopedPermissions]));
  if (!hasAnyPermission(permissions, [PROFILE_READ_PERMISSION])) {
    return NextResponse.json({ success: false, error: 'forbidden' }, { status: 403 });
  }

  const profile = await getUserProfile(targetAccountId);
  if (!profile) return NextResponse.json({ success: false, error: 'user_not_found' }, { status: 404 });

  return NextResponse.json({
    success: true,
    profile: {
      accountId: targetAccountId,
      displayName: profile.nameDisplay || `${profile.nameFirst || ''} ${profile.nameLast || ''}`.trim(),
      displayPhoto: profile.accountPhoto || null,
      neupId: profile.neupIdPrimary || null,
      verified: profile.verified ?? false,
      accountType: profile.accountType || null,
    },
  });
}
