import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { BackButton } from '@neup/components/elements/backButton';
import { Card, CardContent } from '@neup/components/ui/card';
import { TitleSet } from '@neup/components/elements/titleset';
import { Badge } from '@neup/components/ui/badge';
import { FlowLink } from '@/components/flow-link';
import { Clock, UserCircle } from '@/components/icons';
import { getUserProfile } from '@/services/user';
import { hasPendingDirectAccessInvitation } from '@/services/manage/access/page-data';
import { getConnectionDetail } from '@/services/manage/access/connection-actions';
import { AssignAppAccessForm } from '../connections/assign-app-access-form';
import { getDirectMemberAccountId, getDirectMemberDetail, getDirectMembers } from '@/services/manage/access';
import { getDirectAccountAsset, getDirectAccountAssetByChildAccount } from '@/services/manage/account-assets';
import { RemoveMemberButton } from '../_components/remove-member-button';
import { InviteButton } from '../_components/invite-button';
import { cancelDirectInvitation, getDirectAccessAssignmentOptions, inviteDirectMember, removeDirectMember } from '@/services/manage/access/ui-actions';
import { DirectMemberAccessForm } from '../_components/direct-member-access-form';
import { AddUserForm } from '../add-user-form';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { ACCESS_TEAM_ADD_PERMISSIONS } from '@/inapp/permissions/access-view-permissions';
import { formMetadata } from '@neup/core/metadata';

export const metadata: Metadata = formMetadata({ title: 'Access Assignment' });

const FALLBACK_PHOTO = 'https://neupgroup.com/assets/user.png';
const DIRECT_CUSTOM_ROLE_PREFIX = 'account.access.';

type PageProps = {
  searchParams: Promise<{
    connection?: string;
    account?: string;
    asset_id?: string;
    asset_account?: string;
    member_id?: string;
    member?: string;
    mode?: string;
    workingProfile?: string;
    selectedProfile?: string;
    selectedAccount?: string;
  }>;
};

function appendAccessContext(href: string, context: { selectedProfile?: string; mode?: string; workingProfile?: string }) {
  const [pathname, query = ''] = href.split('?', 2);
  const params = new URLSearchParams(query);
  if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  return `${pathname}?${params.toString()}`;
}

function PageHeader({ photo, displayName, description }: { photo: string; displayName: string; description: React.ReactNode }) {
  return <div className="flex items-center gap-4"><span className="shrink-0 overflow-hidden rounded-lg border bg-muted"><Image src={photo} alt={displayName} width={72} height={72} className="h-[72px] w-[72px] object-cover" /></span><div><p className="text-lg font-semibold">{displayName}</p><p className="text-sm text-muted-foreground">{description}</p></div></div>;
}

function InvitedBanner({ message }: { message: string }) {
  return <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/30"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /><p className="text-sm text-amber-700 dark:text-amber-400">{message}</p></div>;
}

function EmptyRoles({ message }: { message: string }) {
  return <Card><CardContent className="flex flex-col items-center gap-2 py-16 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted"><UserCircle className="h-6 w-6 text-muted-foreground" /></span><p className="font-medium">No roles assigned</p><p className="max-w-xs text-sm text-muted-foreground">{message}</p></CardContent></Card>;
}

/** Shows direct account role assignments or connection app role assignments. */
export default async function AssignmentPage({ searchParams }: PageProps) {
  const { connection: connectionId, account, asset_id: assetId, asset_account: legacyAssetAccountId, member_id: memberId, member, mode, workingProfile, selectedProfile, selectedAccount } = await searchParams;
  const accountId = account || member;
  const selectedProfileParam = selectedProfile ?? selectedAccount;
  const accessContext = { selectedProfile: selectedProfileParam, mode, workingProfile };
  const directOwnerContext = selectedProfileParam ?? workingProfile;
  const backToTeam = appendAccessContext('/access/team', accessContext);

  if (assetId || legacyAssetAccountId) {
    const context = await resolveAccessProfileContext({
      selectedProfile: selectedProfileParam,
      workingProfile,
      requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS,
    });
    if (!context) notFound();

    const [asset, team, assignmentOptions] = await Promise.all([
      assetId
        ? getDirectAccountAsset(context.selectedProfile, assetId)
        : getDirectAccountAssetByChildAccount(context.selectedProfile, legacyAssetAccountId!),
      getDirectMembers(context.selectedProfile, { skipPermissionCheck: true, workingAccountId: workingProfile }),
      getDirectAccessAssignmentOptions(context.selectedProfile),
    ]);
    if (!asset?.childAccount) notFound();

    const scopedMembers = memberId ? team.members.filter((teamMember) => teamMember.memberId === memberId) : team.members;
    if (memberId && scopedMembers.length === 0) notFound();
    const targetAccount = asset.childAccount;
    const targetName = targetAccount.brandProfile?.brandName || targetAccount.displayName ||
      [targetAccount.individualProfile?.firstName, targetAccount.individualProfile?.lastName].filter(Boolean).join(' ') ||
      'Account';
    const assignedMemberDetails = await Promise.all(scopedMembers.map(async (teamMember) => ({
      teamMember,
      detail: await getDirectMemberDetail(context.selectedProfile, teamMember.accountId, asset.id),
    })));

    return <main className="grid gap-6">
      <BackButton backsTo={appendAccessContext(`/access/accounts/${asset.id}`, accessContext)} />
      <PageHeader photo={targetAccount.displayImage ?? FALLBACK_PHOTO} displayName={targetName} description={`Manage team access to this account asset under ${team.accountName}.`} />
      {assignedMemberDetails.length ? assignedMemberDetails.map(({ teamMember, detail }) => {
        if (!detail) return null;
        const visibleRoles = detail.roles.filter((role) => !role.roleId.startsWith(DIRECT_CUSTOM_ROLE_PREFIX));
        return <section key={teamMember.accountId} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="font-semibold">{detail.displayName}</h2><p className="text-sm text-muted-foreground">{detail.membershipStatus === 'active' ? 'Team member' : 'Invitation pending'}</p></div>
            <Badge variant="outline">{visibleRoles.length} role{visibleRoles.length === 1 ? '' : 's'}</Badge>
          </div>
          {visibleRoles.length > 0 && <div className="flex flex-wrap gap-2">{visibleRoles.map((role) => <Badge key={role.roleId} variant="secondary">{role.roleName}</Badge>)}</div>}
          {detail.membershipStatus === 'active' && teamMember.accountId !== context.selectedProfile && <DirectMemberAccessForm
            memberAccountId={teamMember.accountId}
            memberDisplayName={detail.displayName}
            roles={assignmentOptions.roles}
            assignedRoleIds={visibleRoles.map((role) => role.roleId)}
            assetAccountId={targetAccount.id}
          />}
        </section>;
      }) : <EmptyRoles message="Add a team member before assigning access to this account asset." />}
    </main>;
  }

  if (connectionId) {
    const connection = await getConnectionDetail(connectionId, directOwnerContext);
    if (!connection || !connection.canGrantDirectAccess) notFound();
    const selectedMember = accountId ? connection.members.find((item) => item.accountId === accountId) ?? null : null;
    if (accountId && !selectedMember) notFound();
    return <div className="grid gap-8"><BackButton backsTo={appendAccessContext(`/access/connections/${connection.id}`, accessContext)} /><TitleSet level={1} title={selectedMember ? 'Edit Connection Access' : 'Add People to This Connection'} subtitle={selectedMember ? `Update direct ${connection.appName} access for ${selectedMember.displayName}.` : `Grant direct access to ${connection.appName} for accounts that already have an active connection.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /><Card><CardContent className="p-0"><AssignAppAccessForm appId={connection.appId} connectionId={connection.id} appName={connection.appName} availableRoles={connection.availableRoles} initialAccount={selectedMember ? { accountId: selectedMember.accountId, displayName: selectedMember.displayName, teamMembershipStatus: 'active' } : null} initialRoleIds={selectedMember?.roles.map((role) => role.roleId) ?? []} /></CardContent></Card></div>;
  }

  const context = await resolveAccessProfileContext({ selectedProfile: selectedProfileParam, workingProfile, requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS });
  if (!context) notFound();
  const ownerId = context.selectedProfile;
  const selectedMemberAccountId = memberId
    ? await getDirectMemberAccountId(ownerId, memberId)
    : accountId;
  if (memberId && !selectedMemberAccountId) notFound();
  if (!selectedMemberAccountId) {
    const ownerProfile = await getUserProfile(ownerId);
    const ownerName = ownerProfile?.nameDisplay ?? ownerId;
    return <div className="grid gap-6"><BackButton backsTo={backToTeam} /><TitleSet level={1} title="Assign Account Access" subtitle={`Enter a NeupID to assign access for ${ownerName}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /><Card><CardContent className="p-4"><AddUserForm /></CardContent></Card></div>;
  }

  const [detail, ownerProfile, isPendingInvitation, assignmentOptions] = await Promise.all([
    getDirectMemberDetail(ownerId, selectedMemberAccountId),
    getUserProfile(ownerId),
    hasPendingDirectAccessInvitation(ownerId, selectedMemberAccountId),
    getDirectAccessAssignmentOptions(ownerId),
  ]);
  if (!detail) notFound();
  const ownerName = ownerProfile?.nameDisplay ?? ownerId;
  const isOwnerAccount = selectedMemberAccountId === ownerId;
  const visibleRoles = detail.roles.filter((role) => !role.roleId.startsWith(DIRECT_CUSTOM_ROLE_PREFIX));
  const isActiveMember = detail.membershipStatus === 'active';
  const hasNoAccess = detail.membershipStatus === 'none';
  const avatar = <span className="flex h-14 w-14 shrink-0 overflow-hidden rounded-full bg-muted"><Image src={detail.accountPhoto ?? FALLBACK_PHOTO} alt={detail.displayName} width={56} height={56} className="h-full w-full object-cover" /></span>;

  return <div className="grid gap-6"><BackButton backsTo={backToTeam} /><PageHeader photo={detail.accountPhoto ?? FALLBACK_PHOTO} displayName={detail.displayName} description={isOwnerAccount ? 'Assign roles on your own account.' : <>Assign roles to <span className="font-medium text-foreground">{detail.displayName}</span> for account of <span className="font-medium text-foreground">{ownerName}</span></>} />
    {isPendingInvitation && <InvitedBanner message={`An invitation has been sent to ${detail.displayName}. Waiting for them to accept.`} />}
    {!isOwnerAccount && isActiveMember && <DirectMemberAccessForm memberAccountId={selectedMemberAccountId} memberDisplayName={detail.displayName} roles={assignmentOptions.roles} assignedRoleIds={visibleRoles.map((role) => role.roleId)} />}
    {visibleRoles.length > 0 ? <Card><CardContent className="divide-y p-0">{visibleRoles.map((role, index) => <div key={`${role.roleId}-${index}`} className="flex items-center gap-4 px-4 py-3">{avatar}<div className="min-w-0"><p className="text-base font-semibold">{detail.displayName}</p><p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">{role.roleName}</span>{role.roleDescription && <> · {role.roleDescription}</>}</p></div><Badge variant="outline">Account role</Badge></div>)}</CardContent></Card> : !isPendingInvitation ? <EmptyRoles message="This account has no roles assigned on your account." /> : null}
    {!isOwnerAccount && <div className="flex justify-start">{hasNoAccess ? <InviteButton displayName={detail.displayName} confirmDescription={`This will send an access invitation to ${detail.displayName}. They will be able to accept or decline it.`} action={inviteDirectMember.bind(null, selectedMemberAccountId, ownerId)} redirectTo={backToTeam} /> : isPendingInvitation || detail.membershipStatus === 'invited' ? <RemoveMemberButton label="Cancel Invitation" confirmTitle="Cancel invitation?" confirmDescription={`This will cancel the pending access invitation sent to ${detail.displayName}. They will no longer be able to accept it.`} action={cancelDirectInvitation.bind(null, selectedMemberAccountId, ownerId)} redirectTo={backToTeam} variant="outline" /> : <RemoveMemberButton label="Remove All Access" confirmTitle="Remove all access?" confirmDescription={`This will remove all roles ${detail.displayName} holds on your account. This cannot be undone.`} action={removeDirectMember.bind(null, selectedMemberAccountId, ownerId)} redirectTo={backToTeam} />}</div>}
    <FlowLink href={appendAccessContext('/access/accounts', accessContext)} className="text-sm text-muted-foreground">Manage account assets</FlowLink>
  </div>;
}

/** Renders assignment details while account and role data load. */
export function AssignmentPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading access assignment"><div className="h-5 w-24 rounded bg-muted" /><div className="h-14 w-72 rounded bg-muted" /><div className="h-40 rounded-xl bg-muted/60" /><div className="h-24 rounded-xl bg-muted/60" /></main>;
}
