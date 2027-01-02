import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Card, CardContent } from '@neup/components/ui/card';
import { TitleSet } from '@neup/components/elements/titleset';
import { FlowLink } from '@/components/flow-link';
import { ChevronLeft, Clock } from '@/components/icons';
import { RoleAssignmentWorkflow } from '../_components/role-assignment-workflow';
import { getUserProfile } from '@/services/user';
import { hasPendingDirectAccessInvitation } from '@/services/manage/access/page-data';
import { getConnectionDetail } from '@/services/manage/access/connection-actions';
import { AssignAppAccessForm } from '../assetConnections/assign-app-access-form';
import { getDirectMemberAccountId, getDirectMemberDetail, getDirectMemberRoleAssignments, getDirectMembers } from '@/services/manage/access';
import { getApplicationGroupMembers, getDirectAccountApplication, getDirectAccountApplications, getDirectAccountAsset, getDirectAccountAssetByChildAccount, getDirectAccountAssets } from '@/services/manage/account-assets';
import { InviteButton } from '../_components/invite-button';
import { canManageDirectTeamMembers, getApplicationAssignmentPolicy, getDirectAccessAssignmentOptions, inviteDirectMember } from '@/services/manage/access/access-management';
import { AddUserForm } from '../add-user-form';
import { InviteTeamCard } from '../memberTeam/invite-team-card';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import {
  ACCESS_TEAM_ADD_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';
import { formMetadata } from '@neup/core/metadata';
import { formatAccountType } from '@/lib/format-account-type';
import { canUpdateDirectMemberRole } from '@/services/manage/access/access-management';
import { MemberRoleEditor } from '../_components/member-role-editor';
import { ApplicationAssignmentWorkflow } from '../assetApplications/application-assignment-workflow';
import { getApplicationAccessAssignmentOptions } from '@/services/manage/access/access-management';

export const metadata: Metadata = formMetadata({ title: 'Access Assignment' });

const DIRECT_CUSTOM_ROLE_PREFIX = 'account.access.';

type PageProps = {
  searchParams: Promise<{
    connection?: string;
    account?: string;
    asset_id?: string;
    asset_account?: string;
    assetApplication?: string;
    member_id?: string;
    member?: string;
    mode?: string;
    invite?: string;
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

// Uses Next Link's configured basePath exactly once for assignment back links.
function AssignmentBackLink({ href }: { href: string }) {
  return <FlowLink href={href} className="inline-flex items-center gap-1 pl-0 text-muted-foreground hover:text-foreground hover:underline">
    <ChevronLeft className="h-4 w-4" />
    Go back
  </FlowLink>;
}

function PageHeader({ displayName, description }: { displayName: string; description: React.ReactNode }) {
  return <TitleSet level={1} title={displayName} subtitle={description} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />;
}

function InvitedBanner({ message }: { message: string }) {
  return <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/30"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /><p className="text-sm text-amber-700 dark:text-amber-400">{message}</p></div>;
}

/** Shows direct account role assignments or connection app role assignments. */
export default async function AssignmentPage({ searchParams }: PageProps) {
  const { connection: connectionId, account, asset_id: assetId, asset_account: legacyAssetAccountId, assetApplication: assetApplicationId, member_id: memberId, member, mode, invite, workingProfile, selectedProfile, selectedAccount } = await searchParams;
  const accountId = account || member;
  const selectedProfileParam = selectedProfile ?? selectedAccount;
  const accessContext = { selectedProfile: selectedProfileParam, mode, workingProfile };
  const directOwnerContext = selectedProfileParam ?? workingProfile;
  const backToTeam = appendAccessContext('/access/memberTeam', accessContext);
  const viewContext = await resolveAccessProfileContext({
    selectedProfile: selectedProfileParam,
    workingProfile,
    allowManagedAccountGrant: true,
    allowTeamManagementRole: true,
  });
  if (!viewContext) notFound();

  const canAssign = Boolean(await resolveAccessProfileContext({
    selectedProfile: selectedProfileParam,
    workingProfile,
    requiredPermissions: ACCESS_TEAM_ADD_PERMISSIONS,
  }));
  const canInvite = await canManageDirectTeamMembers(selectedProfileParam, workingProfile);

  if (invite === 'team') {
    if (!canInvite) notFound();
    return <main className="grid gap-6">
      <AssignmentBackLink href={backToTeam} />
      <PageHeader displayName="Invite to team" description="Find someone by their NeupID to invite them to this team." />
      <InviteTeamCard canInvite />
    </main>;
  }

  if (assetApplicationId) {
    const [applicationAsset, groupMembers, groupApplications, assignmentPolicy] = await Promise.all([
      getDirectAccountApplication(viewContext.selectedProfile, assetApplicationId),
      getApplicationGroupMembers(assetApplicationId),
      getDirectAccountApplications(viewContext.selectedProfile),
      getApplicationAssignmentPolicy(viewContext.selectedProfile, assetApplicationId),
    ]);
    if (!applicationAsset?.childApplication) notFound();

    const assignableMembers = groupMembers.filter((teamMember) => {
      if (!assignmentPolicy.actorRole || !assignmentPolicy.actorAccountId) return false;
      if (teamMember.accountId === assignmentPolicy.actorAccountId) return true;
      if (assignmentPolicy.actorRole === 'owner') return ['manager', 'assistant', 'dependent'].includes(teamMember.role);
      return ['assistant', 'member', 'dependent', 'ownerDependent'].includes(teamMember.role);
    });
    const assignableMemberIds = new Set(assignableMembers.map((teamMember) => teamMember.accountId));

    const applications = await Promise.all(groupApplications.flatMap((groupApplication) => {
      const application = groupApplication.childApplication;
      if (!application) return [];
      return [getApplicationAccessAssignmentOptions(viewContext.selectedProfile, application.id).then((assignmentOptions) => ({
        id: application.id,
        name: application.name,
        description: application.description ?? undefined,
        icon: application.icon ?? undefined,
        roles: assignmentOptions.roles,
        existingAssignments: groupApplication.accessRows
          .filter((assignment: { memberAccount: { id: string } }) => assignableMemberIds.has(assignment.memberAccount.id))
          .map((assignment: { memberAccount: { id: string }; roleId: string }) => ({ memberAccountId: assignment.memberAccount.id, roleId: assignment.roleId })),
      }))];
    }));

    return <main className="grid gap-6">
      <AssignmentBackLink href={appendAccessContext(`/access/assetApplications/${encodeURIComponent(assetApplicationId)}`, accessContext)} />
      <PageHeader
        displayName="Application role assignment"
        description="Choose group accounts, applications, and the roles to assign."
      />
      <ApplicationAssignmentWorkflow
        applications={applications}
        members={assignableMembers.map((teamMember) => ({
          accountId: teamMember.accountId,
          displayName: teamMember.displayName,
          accountPhoto: teamMember.accountPhoto,
        }))}
        initialApplicationIds={[applicationAsset.childApplication.id]}
        selectedAccountId={viewContext.selectedProfile}
        canAssign={Boolean(assignmentPolicy.actorRole)}
      />
    </main>;
  }

  if (assetId || legacyAssetAccountId) {
    const [asset, team, assignmentOptions, accountAssets, existingAssignments, ownerProfile] = await Promise.all([
      assetId
        ? getDirectAccountAsset(viewContext.selectedProfile, assetId)
        : getDirectAccountAssetByChildAccount(viewContext.selectedProfile, legacyAssetAccountId!),
      getDirectMembers(viewContext.selectedProfile, { skipPermissionCheck: true, workingAccountId: workingProfile }),
      getDirectAccessAssignmentOptions(viewContext.selectedProfile),
      getDirectAccountAssets(viewContext.selectedProfile),
      getDirectMemberRoleAssignments(viewContext.selectedProfile),
      getUserProfile(viewContext.selectedProfile),
    ]);
    if (!asset?.childAccount) notFound();

    const scopedMembers = memberId ? team.members.filter((teamMember) => teamMember.memberId === memberId) : team.members;
    if (memberId && scopedMembers.length === 0) notFound();
    const targetAccount = asset.childAccount;
    const targetName = targetAccount.brandProfile?.brandName || targetAccount.displayName ||
      [targetAccount.individualProfile?.firstName, targetAccount.individualProfile?.lastName].filter(Boolean).join(' ') ||
      'Account';
    const selectedMemberName = memberId ? scopedMembers[0]?.displayName ?? memberId : undefined;
    const assetType = formatAccountType(targetAccount.accountType);
    const assignmentDescription = memberId
      ? `For member ${selectedMemberName}'s access to asset ${assetType} ${targetName}`
      : `For asset ${assetType} ${targetName}`;
    const currentAssignmentDetails = await Promise.all(team.members
      .filter((teamMember) => teamMember.status === 'active')
      .map(async (teamMember) => ({ teamMember, detail: await getDirectMemberDetail(viewContext.selectedProfile, teamMember.accountId, asset.id) })));
    const currentAssignments = currentAssignmentDetails.flatMap(({ teamMember, detail }) => detail?.roles
      .filter((role) => !role.roleId?.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))
      .map((role) => ({ accessId: role.accessId, memberAccountId: teamMember.accountId, memberName: detail.displayName, memberPhoto: detail.accountPhoto, resourceName: role.resourceName, resourceImage: role.resourceImage, roleName: role.roleName })) ?? []);

    return <main className="grid gap-6">
      <AssignmentBackLink href={appendAccessContext(`/access/assetAccounts/${asset.id}`, accessContext)} />
      <PageHeader displayName="Role assignment" description={assignmentDescription} />
      <RoleAssignmentWorkflow
        title={memberId ? 'Update role assignment for this account for this asset.' : 'Update role assignment for this asset.'}
        ownerAccountId={viewContext.selectedProfile}
        ownerName={ownerProfile?.nameDisplay ?? viewContext.selectedProfile}
        ownerImage={ownerProfile?.accountPhoto}
        members={team.members.filter((teamMember) => teamMember.status === 'active').map((teamMember) => ({ accountId: teamMember.accountId, displayName: teamMember.displayName, accountPhoto: teamMember.accountPhoto }))}
        assets={accountAssets.flatMap((accountAsset) => accountAsset.status === 'active' && accountAsset.childAccount && accountAsset.childAccount.id !== viewContext.selectedProfile ? [{ accountId: accountAsset.childAccount.id, name: accountAsset.childAccount.brandProfile?.brandName || accountAsset.childAccount.displayName || accountAsset.childAccount.id, type: formatAccountType(accountAsset.childAccount.accountType), image: accountAsset.childAccount.displayImage ?? undefined }] : [])}
        roles={assignmentOptions.roles}
        existingAssignments={existingAssignments.filter((assignment) => !assignment.role.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))}
        currentAssignments={currentAssignments}
        initialMemberAccountIds={memberId && scopedMembers[0]?.accountId ? [scopedMembers[0].accountId] : []}
        initialAssetAccountIds={[targetAccount.id]}
        canAssign={canAssign}
        selectedAccountId={selectedProfileParam ?? workingProfile ?? null}
      />
    </main>;
  }

  if (connectionId) {
    const connection = await getConnectionDetail(connectionId, directOwnerContext, { skipPermissionCheck: true });
    if (!connection) notFound();
    const selectedMember = accountId ? connection.members.find((item) => item.accountId === accountId) ?? null : null;
    if (accountId && !selectedMember) notFound();
    return <div className="grid gap-8"><AssignmentBackLink href={appendAccessContext(`/access/assetConnections/${connection.id}`, accessContext)} /><TitleSet level={1} title={selectedMember ? 'Edit Connection Access' : 'Add People to This Connection'} subtitle={selectedMember ? `Update direct ${connection.appName} access for ${selectedMember.displayName}.` : `Grant direct access to ${connection.appName} for accounts that already have an active connection.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /><Card><CardContent className="p-0">{connection.canGrantDirectAccess ? <AssignAppAccessForm appId={connection.appId} connectionId={connection.id} appName={connection.appName} availableRoles={connection.availableRoles} initialAccount={selectedMember ? { accountId: selectedMember.accountId, displayName: selectedMember.displayName, teamMembershipStatus: 'active' } : null} initialRoleIds={selectedMember?.roles.map((role) => role.roleId) ?? []} /> : <p className="p-4 text-sm text-muted-foreground">You can view this connection, but you do not have permission to change its access.</p>}</CardContent></Card></div>;
  }

  const ownerId = viewContext.selectedProfile;
  const selectedMemberAccountId = memberId
    ? await getDirectMemberAccountId(ownerId, memberId)
    : accountId;
  if (memberId && !selectedMemberAccountId) notFound();
  if (!selectedMemberAccountId) {
    const [ownerProfile, team, accountAssets, assignmentOptions, existingAssignments] = await Promise.all([
      getUserProfile(ownerId),
      getDirectMembers(ownerId, { skipPermissionCheck: true, workingAccountId: workingProfile }),
      getDirectAccountAssets(ownerId),
      getDirectAccessAssignmentOptions(ownerId),
      getDirectMemberRoleAssignments(ownerId),
    ]);
    const ownerName = ownerProfile?.nameDisplay ?? ownerId;
    const assignableMembers = team.members.filter((teamMember) => teamMember.status === 'active');
    const currentAssignmentDetails = await Promise.all(assignableMembers.map(async (teamMember) => ({ teamMember, detail: await getDirectMemberDetail(ownerId, teamMember.accountId) })));
    const currentAssignments = currentAssignmentDetails.flatMap(({ teamMember, detail }) => detail?.roles
      .filter((role) => !role.roleId?.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))
      .map((role) => ({ accessId: role.accessId, memberAccountId: teamMember.accountId, memberName: detail.displayName, memberPhoto: detail.accountPhoto, resourceName: role.resourceName, resourceImage: role.resourceImage, roleName: role.roleName })) ?? []);
    return <div className="grid gap-6"><AssignmentBackLink href={backToTeam} /><TitleSet level={1} title="Assign Account Access" subtitle={`Choose a member and roles for ${ownerName}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />{assignableMembers.length > 0 ? <RoleAssignmentWorkflow
      title="Update role assignment for this account."
      ownerAccountId={ownerId}
      ownerName={ownerName}
      ownerImage={ownerProfile?.accountPhoto}
      members={assignableMembers.map((teamMember) => ({ accountId: teamMember.accountId, displayName: teamMember.displayName, accountPhoto: teamMember.accountPhoto }))}
      assets={accountAssets.flatMap((accountAsset) => accountAsset.status === 'active' && accountAsset.childAccount && accountAsset.childAccount.id !== ownerId ? [{ accountId: accountAsset.childAccount.id, name: accountAsset.childAccount.brandProfile?.brandName || accountAsset.childAccount.displayName || accountAsset.childAccount.id, type: formatAccountType(accountAsset.childAccount.accountType), image: accountAsset.childAccount.displayImage ?? undefined }] : [])}
      roles={assignmentOptions.roles}
      existingAssignments={existingAssignments.filter((assignment) => !assignment.role.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))}
      currentAssignments={currentAssignments}
      initialMemberAccountIds={[]}
      initialAssetAccountIds={[ownerId]}
      canAssign={canAssign}
      selectedAccountId={selectedProfileParam ?? workingProfile ?? null}
    /> : <Card><CardContent className="grid gap-4 p-4"><p className="text-sm text-muted-foreground">Add a team member before assigning roles.</p>{canAssign ? <AddUserForm /> : <p className="text-sm text-muted-foreground">You can view account access, but you do not have permission to add members.</p>}</CardContent></Card>}</div>;
  }

  const [detail, isPendingInvitation, assignmentOptions, team, accountAssets, existingAssignments, ownerProfile] = await Promise.all([
    getDirectMemberDetail(ownerId, selectedMemberAccountId),
    hasPendingDirectAccessInvitation(ownerId, selectedMemberAccountId),
    getDirectAccessAssignmentOptions(ownerId),
    getDirectMembers(ownerId, { skipPermissionCheck: true, workingAccountId: workingProfile }),
    getDirectAccountAssets(ownerId),
    getDirectMemberRoleAssignments(ownerId),
    getUserProfile(ownerId),
  ]);
  if (!detail) notFound();
  const memberRoleUpdate = memberId
    ? await canUpdateDirectMemberRole(ownerId, memberId)
    : null;
  const teamMember = team.members.find((item) => item.accountId === selectedMemberAccountId);
  const isOwnerAccount = selectedMemberAccountId === ownerId;
  const isActiveMember = detail.membershipStatus === 'active';
  const hasNoAccess = detail.membershipStatus === 'none';
  const currentAssignmentDetails = isActiveMember
    ? await Promise.all(team.members.filter((teamMember) => teamMember.status === 'active').map(async (teamMember) => ({ teamMember, detail: teamMember.accountId === selectedMemberAccountId ? detail : await getDirectMemberDetail(ownerId, teamMember.accountId) })))
    : [];
  const currentAssignments = currentAssignmentDetails.flatMap(({ teamMember, detail: memberDetail }) => memberDetail?.roles
    .filter((role) => !role.roleId?.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))
    .map((role) => ({ accessId: role.accessId, memberAccountId: teamMember.accountId, memberName: memberDetail.displayName, memberPhoto: memberDetail.accountPhoto, resourceName: role.resourceName, resourceImage: role.resourceImage, roleName: role.roleName })) ?? []);
  const canUpdateMemberRole = Boolean(isActiveMember && memberRoleUpdate?.allowed && teamMember && (memberRoleUpdate.memberRole === 'manager' || memberRoleUpdate.memberRole === 'member' || memberRoleUpdate.memberRole === 'assistant'));
  const roleAssignment = <RoleAssignmentWorkflow
    title="Update role assignment for this account."
    ownerAccountId={ownerId}
    ownerName={ownerProfile?.nameDisplay ?? ownerId}
    ownerImage={ownerProfile?.accountPhoto}
    members={team.members.filter((teamMember) => teamMember.status === 'active').map((teamMember) => ({ accountId: teamMember.accountId, displayName: teamMember.displayName, accountPhoto: teamMember.accountPhoto }))}
    assets={accountAssets.flatMap((accountAsset) => accountAsset.status === 'active' && accountAsset.childAccount && accountAsset.childAccount.id !== ownerId ? [{ accountId: accountAsset.childAccount.id, name: accountAsset.childAccount.brandProfile?.brandName || accountAsset.childAccount.displayName || accountAsset.childAccount.id, type: formatAccountType(accountAsset.childAccount.accountType), image: accountAsset.childAccount.displayImage ?? undefined }] : [])}
    roles={assignmentOptions.roles}
    existingAssignments={existingAssignments.filter((assignment) => !assignment.role.startsWith(DIRECT_CUSTOM_ROLE_PREFIX))}
    currentAssignments={currentAssignments}
    initialMemberAccountIds={[selectedMemberAccountId]}
    initialAssetAccountIds={[ownerId]}
    canAssign={canAssign}
    renderInCardGroup={canUpdateMemberRole}
    selectedAccountId={selectedProfileParam ?? workingProfile ?? null}
  />;
  return <div className="grid gap-6"><AssignmentBackLink href={backToTeam} /><PageHeader displayName="Role assignment" description={`For member ${detail.displayName}`} />
    {isPendingInvitation && <InvitedBanner message={`An invitation has been sent to ${detail.displayName}. Waiting for them to accept.`} />}
    {canUpdateMemberRole ? (
      <MemberRoleEditor
        parentAccountId={ownerId}
        memberId={memberId!}
        memberName={detail.displayName}
        currentRole={memberRoleUpdate!.memberRole as 'manager' | 'member' | 'assistant'}
        actorRole={memberRoleUpdate!.actorRole!}
      >
        {roleAssignment}
      </MemberRoleEditor>
    ) : isActiveMember ? roleAssignment : null}
    {!isOwnerAccount && canInvite && hasNoAccess && <div className="flex justify-start"><InviteButton displayName={detail.displayName} confirmDescription={`This will send an access invitation to ${detail.displayName}. They will be able to accept or decline it.`} action={inviteDirectMember.bind(null, selectedMemberAccountId, ownerId)} redirectTo={backToTeam} /></div>}
  </div>;
}

/** Renders assignment details while account and role data load. */
export function AssignmentPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading access assignment"><div className="h-5 w-24 rounded bg-muted" /><div className="h-14 w-72 rounded bg-muted" /><div className="h-40 rounded-xl bg-muted/60" /><div className="h-24 rounded-xl bg-muted/60" /></main>;
}
