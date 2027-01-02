import { NextResponse, type NextRequest } from 'next/server';
import { getActiveSession } from '@/services/account/verify';
import { getRequestAuthToken } from '@/services/auth/request-auth';
import { getGroupIdForAccount } from '@/services/group-lookup';
import { getDirectAccountConnections } from '@/services/manage/account-assets';
import prisma from '@neup/core/database/prisma';
import { checkGrantedPermissions } from '@/services/user';

/**
 * ::neup.documentation::access-connection-assets-endpoint
 * ::api GET /bridge/api.v1/access/assets/connections
 *
 * Returns connection assets attached to an account group.
 *
 * ::public
 *
 * Each result includes the asset ID and status, plus the linked connection and its account, application, status, and connection time. Data is loaded by `getDirectAccountConnections()`.
 *
 * ::public end
 *
 * ::private
 *
 * The route validates the session and group access before calling the existing account-assets function with the resolved `groupId`.
 *
 * ::private end
 *
 * ::param external group
 * ::datatype string
 * ::required false
 *
 * Group UUID. When omitted, the authenticated account's group is used.
 *
 * ::details
 *
 * Requires a valid account session. Viewing another account's group requires `access.view` on that account.
 *
 * ::returns object
 *
 * `{ status: true, result: { groupId, connections } }`
 *
 * ::end
 */
export const dynamic = 'force-dynamic';

/** Returns connection assets for the authenticated account's group or the supplied group. */
export async function GET(request: NextRequest) {
  const session = await getActiveSession({ authToken: getRequestAuthToken(request) });
  if (!session) return NextResponse.json({ status: false, error: { code: 'unauthorized', description: 'A valid account session is required.' } }, { status: 401 });
  const groupId = request.nextUrl.searchParams.get('group')?.trim() || await getGroupIdForAccount(session.accountId);
  if (!groupId) return NextResponse.json({ status: false, error: { code: 'group_not_found', description: 'No group is associated with the authenticated account.' } }, { status: 404 });
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { accountId: true, parentMembers: { where: { status: 'active', role: { in: ['self', 'owner', 'ownerDependent', 'guardian', 'dependent'] } }, orderBy: [{ addedOn: 'asc' }, { id: 'asc' }], take: 1, select: { accountId: true } } } });
  if (!group) return NextResponse.json({ status: false, error: { code: 'group_not_found', description: 'The requested group was not found.' } }, { status: 404 });
  const accountId = group.accountId ?? group.parentMembers[0]?.accountId;
  if (!accountId) return NextResponse.json({ status: false, error: { code: 'group_owner_not_found', description: 'The requested group has no account owner.' } }, { status: 404 });
  if (accountId !== session.accountId && !await checkGrantedPermissions(['access.view'], session.accountId, accountId)) return NextResponse.json({ status: false, error: { code: 'forbidden', description: 'You do not have permission to view this group.' } }, { status: 403 });
  const connections = await getDirectAccountConnections(accountId, { groupId });
  return NextResponse.json({ status: true, result: { groupId, connections } });
}
