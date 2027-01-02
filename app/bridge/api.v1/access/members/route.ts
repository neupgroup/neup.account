import { NextResponse, type NextRequest } from 'next/server';
import { getActiveSession } from '@/services/account/verify';
import { getRequestAuthToken } from '@/services/auth/request-auth';
import { getGroupIdForAccount } from '@/services/group-lookup';
import { getDirectMembers } from '@/services/manage/access';
import prisma from '@neup/core/database/prisma';
import { checkGrantedPermissions } from '@/services/user';

/**
 * ::neup.documentation::access-members-endpoint
 * ::api GET /bridge/api.v1/access/members
 *
 * Returns the team roster for an account group.
 *
 * ::public
 *
 * With no query parameter, the endpoint resolves the authenticated account's group through `getGroupIdForAccount()`. Pass `group` to inspect a specific group. The response includes the group identifier and the `getDirectMembers()` roster, including active members and pending invitations.
 *
 * ::public end
 *
 * ::private
 *
 * The route validates the request session, resolves the group's account owner, and checks delegated `access.view` permission when the owner differs from the requester. Member data is loaded by `services/manage/access`.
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
 * `{ status: true, result: { groupId, accountName, accountType, ownerPhoto, ownerMemberId, teamAccountId, members } }`
 *
 * ::end
 */
export const dynamic = 'force-dynamic';

/** Returns the team members for the authenticated account's group or the supplied group. */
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
  const team = await getDirectMembers(accountId, { skipPermissionCheck: true, groupId });
  return NextResponse.json({ status: true, result: { groupId, ...team } });
}
