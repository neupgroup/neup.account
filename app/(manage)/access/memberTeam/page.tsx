import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getDirectMembers } from '@/services/manage/access';
import { getUserProfile } from '@/services/user';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { logActivity } from '@/services/activity/log';
import { activityAction } from '@/services/activity/format';
import { canManageDirectTeamMembers } from '@/services/manage/access/access-management';
import { InviteTeamCard } from './invite-team-card';
import { canViewFullAssetGroup, getAssetPageMembershipRole } from '@/services/manage/access/asset-page-visibility';

type PageProps = {
  searchParams: Promise<{ mode?: string; workingProfile?: string; selectedProfile?: string }>;
};

export const metadata: Metadata = formMetadata({ title: 'Team Management' });

type MemberStatus = 'active' | 'invited' | 'on_hold' | 'expired';

type MemberCardRow = {
  id: string;
  name: string;
  description: string;
  status: MemberStatus;
  image?: string;
  isSelf?: boolean;
  actionHref: string;
};

/** Formats a stored membership role for display on a team member card. */
function formatMembershipRole(role: 'self' | 'owner' | 'ownerDependent' | 'guardian' | 'administrator' | 'manager' | 'member' | 'assistant' | 'dependent') {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

const FALLBACK_PHOTO = 'https://neupgroup.com/assets/user.png';

function appendAccessContext(
  href: string,
  context: { selectedProfile?: string; mode?: string; workingProfile?: string },
) {
  const params = new URLSearchParams();
  const [pathname, query = ''] = href.split('?', 2);
  const existingParams = new URLSearchParams(query);

  existingParams.forEach((value, key) => {
    params.append(key, value);
  });
  if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);

  return `${pathname}?${params.toString()}`;
}

function MembersCards({ rows }: { rows: MemberCardRow[] }) {
  const dotClassByStatus: Record<MemberStatus, string> = {
    active: 'bg-emerald-500',
    invited: 'bg-blue-500',
    on_hold: 'bg-muted-foreground',
    expired: 'bg-muted-foreground',
  };

  return (
    <>
      {rows.map((row) => (
        <CardGroupItem
          key={row.id}
          href={row.actionHref}
          title={row.name}
          description={row.description}
          leading={
            <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-muted">
              <Image
                src={row.image || FALLBACK_PHOTO}
                alt={`${row.name} profile photo`}
                width={44}
                height={44}
                className="h-full w-full object-cover"
              />
            </span>
          }
          trailing={!row.isSelf && (row.status === 'active' || row.status === 'invited') ? (
            <span aria-label={row.status} className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClassByStatus[row.status]}`} />
          ) : undefined}
        />
      ))}
    </>
  );
}

function MembersLayout({
  backHref,
  description,
  canInvite,
  inviteHref,
  content,
}: {
  backHref: string;
  description: string;
  canInvite: boolean;
  inviteHref: string;
  content: React.ReactNode;
}) {
  return (
    <div className="grid gap-8">
      <BackButton backsTo={backHref} />

      <TitleSet level={1}
        title="Members with Access"
        subtitle={description}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <div className="grid gap-3">
        <CardGroup>
          <InviteTeamCard canInvite={canInvite} href={inviteHref} />
          {content}
        </CardGroup>
      </div>
    </div>
  );
}

/**
 * ::neup.documentation::access-team-page
 * ::title Access Team Page
 *
 * Renders team membership and account role assignments for the selected account.
 *
 * ::public
 *
 * The page accepts `selectedProfile`, `mode`, and `workingProfile` query parameters. Local navigation keeps the selected-profile context intact.
 *
 * ::public end
 *
 * ::private
 *
 * Navigation appends `selectedProfile` and `workingProfile` because downstream access pages resolve the selected and acting profile from those query params rather than from the default session context.
 *
 * ::private end
 *
 * ::end
 */
async function DirectAccountPage({
  accountId,
  mode,
  workingProfile,
  skipPermissionCheck,
  canInvite,
  visibleMemberAccountId,
}: {
  accountId: string;
  mode?: string;
  workingProfile?: string;
  skipPermissionCheck: boolean;
  canInvite: boolean;
  visibleMemberAccountId?: string;
}) {
  const { accountName, accountType, ownerPhoto, ownerMemberId, teamAccountId, members } = await getDirectMembers(accountId, {
    skipPermissionCheck,
    workingAccountId: workingProfile,
  });
  const hrefContext = { selectedProfile: accountId, mode, workingProfile };

  return (
    <MembersLayout
      backHref={appendAccessContext('/access', hrefContext)}
      description={`Members with access to profile "${accountName}"`}
      canInvite={canInvite}
      inviteHref={appendAccessContext('/access/assignment?invite=team', hrefContext)}
        content={
          <MembersCards
            rows={[
              {
                id: `account-owner:${accountId}`,
                name: accountName,
                description: 'Your account',
                status: 'active',
                image: ownerPhoto ?? undefined,
                isSelf: true,
                actionHref: appendAccessContext(
                  ownerMemberId
                    ? `/access/assignment?member_id=${ownerMemberId}`
                    : `/access/assignment?account=${accountId}`,
                  hrefContext,
                ),
              },
      ...members.filter((member) => member.accountId !== teamAccountId && (
        !visibleMemberAccountId ||
        member.accountId === visibleMemberAccountId ||
        member.role === 'owner' ||
        member.role === 'manager'
      )).map((member) => ({
                id: `account:${accountId}:${member.accountId}`,
                name: member.displayName,
                description: member.status === 'invited'
                  ? `${formatMembershipRole(member.role)} · Invitation pending`
                  : `${formatMembershipRole(member.role)} · ${member.roleCount} role${member.roleCount !== 1 ? 's' : ''}, ${member.isPermanent ? 'permanent' : 'temporary'} account`,
                status: member.status,
                image: member.accountPhoto,
                isSelf: false,
                actionHref: appendAccessContext(
                  member.memberId
                    ? `/access/assignment?member_id=${member.memberId}`
                    : `/access/assignment?account=${member.accountId}`,
                  hrefContext,
                ),
              })),
            ]}
          />
        }
    >
    </MembersLayout>
  );
}

export default async function TeamPage({ searchParams }: PageProps) {
  const { mode, workingProfile, selectedProfile } = await searchParams;
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
    allowTeamManagementRole: true,
    allowAssistantTeamRole: true,
  });

  if (!accessContext) notFound();

  const membershipRole = await getAssetPageMembershipRole(accessContext.selectedProfile, accessContext.signedInProfile);
  const canViewAllMembers = canViewFullAssetGroup(membershipRole, accessContext.selectedProfile, accessContext.signedInProfile);
  if (!canViewAllMembers && membershipRole !== 'assistant') notFound();
  const canInvite = canViewAllMembers && await canManageDirectTeamMembers(accessContext.selectedProfile, workingProfile);

  await logActivity(
    accessContext.selectedProfile,
    activityAction.accessView(),
    'Success',
    undefined,
    accessContext.signedInProfile,
    undefined,
    [{ workingProfile: accessContext.workingProfile }],
  );

  return (
    <DirectAccountPage
      accountId={accessContext.selectedProfile}
      mode={mode}
      workingProfile={workingProfile}
      skipPermissionCheck
      canInvite={canInvite}
      visibleMemberAccountId={canViewAllMembers ? undefined : accessContext.signedInProfile}
    />
  );
}
