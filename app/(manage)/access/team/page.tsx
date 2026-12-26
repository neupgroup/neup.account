import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { Card, CardContent } from '@neup/components/ui/card';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { Shield, ChevronRight } from '@/components/icons';
import { getDirectMembers } from '@/services/manage/access';
import { getTeamAssetPageData } from '@/services/manage/access/page-data';
import { getUserProfile } from '@/services/user';
import { getActiveAccountId, getPersonalAccountId } from '@/services/account/verify';
import { AssetMemberLookupForm } from '../_components/asset-member-lookup-form';
import { FlowLink } from '@/components/flow-link';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { logActivity } from '@/services/log-actions';
import { activityAction } from '@/services/activity-action';
import { getAccountPortfolio, getAccountPortfolios } from '@/services/manage/portfolios';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';

type PageProps = {
  searchParams: Promise<{ portfolio?: string; asset?: string; mode?: string; workingProfile?: string; selectedProfile?: string }>;
};

export const metadata: Metadata = formMetadata({ title: 'Team Management' });

type MemberStatus = 'active' | 'invited' | 'on_hold' | 'expired';

type MemberCardRow = {
  id: string;
  name: string;
  description: string;
  status: MemberStatus;
  isSelf?: boolean;
  actionHref: string;
};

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
    <div className="divide-y">
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-medium text-foreground">
                {row.name}
                {row.isSelf ? ' (you)' : ''}
              </p>
              {!row.isSelf && (row.status === 'active' || row.status === 'invited') && (
                <span
                  aria-hidden="true"
                  className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${dotClassByStatus[row.status]}`}
                />
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{row.description}</p>
          </div>
          <FlowLink href={row.actionHref} className="inline-flex items-center gap-1 text-sm font-medium">
                Open
                <ChevronRight className="h-4 w-4" />
          </FlowLink>
        </div>
      ))}
    </div>
  );
}

function MembersLayout({
  backHref,
  description,
  addForm,
  content,
}: {
  backHref: string;
  description: string;
  addForm: React.ReactNode;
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
        {addForm}

        <Card>
          <CardContent className="p-0">{content}</CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyMembers({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Shield className="h-6 w-6 text-muted-foreground" />
      </span>
      <p className="font-medium">No members yet</p>
      <p className="text-sm text-muted-foreground max-w-xs">{message}</p>
    </div>
  );
}

/**
 * ::neup.documentation::access-team-page
 * ::title Access Team Page
 *
 * Renders the team-management views for direct profile access, portfolio members, and asset-member lookups.
 *
 * ::public
 *
 * The page accepts `selectedProfile`, `portfolio`, `asset`, `mode`, and `workingProfile` query parameters. Local navigation keeps the selected-profile context intact.
 *
 * ::public end
 *
 * ::private
 *
 * Each branch appends `selectedProfile` and `workingProfile` to child routes because downstream access pages resolve the selected and acting profile from those query params rather than from the default session context.
 *
 * ::private end
 *
 * ::end
 */
async function DirectAccountPage({
  accountId,
  portfolioId,
  mode,
  workingProfile,
  skipPermissionCheck,
}: {
  accountId: string;
  portfolioId?: string;
  mode?: string;
  workingProfile?: string;
  skipPermissionCheck: boolean;
}) {
  const { accountName, members } = await getDirectMembers(accountId, { skipPermissionCheck });
  const hrefContext = { selectedProfile: accountId, mode, workingProfile };

  return (
    <MembersLayout
      backHref={appendAccessContext('/access', hrefContext)}
      description={`Members with access to profile "${accountName}"`}
      addForm={portfolioId ? (
        <CardGroup>
          <CardGroupItem
            href={`/access/team/add?portfolio=${encodeURIComponent(portfolioId)}`}
            iconKey="access"
            title="Add another member"
            description="Invite someone to join this portfolio."
          />
        </CardGroup>
      ) : null}
        content={
          <MembersCards
            rows={[
              {
                id: `account-owner:${accountId}`,
                name: accountName,
                description: 'Account Owner',
                status: 'active',
                isSelf: true,
                actionHref: appendAccessContext(`/access/assign?account=${accountId}`, hrefContext),
              },
              ...members.map((member) => ({
                id: `account:${accountId}:${member.accountId}`,
                name: member.displayName,
                description: member.status === 'invited'
                  ? 'Invitation pending'
                  : `${member.roleCount} role${member.roleCount !== 1 ? 's' : ''}, ${member.isPermanent ? 'permanent' : 'temporary'} account`,
                status: member.status,
                isSelf: false,
                actionHref: appendAccessContext(`/access/assign?account=${member.accountId}`, hrefContext),
              })),
            ]}
          />
        }
    >
    </MembersLayout>
  );
}

async function AssetMembersPage({
  assetRef,
  accountId,
  rootMode,
  mode,
  workingProfile,
}: {
  assetRef: string;
  accountId: string;
  rootMode: boolean;
  mode?: string;
  workingProfile?: string;
}) {
  const hrefContext = { selectedProfile: accountId, mode, workingProfile };

  const toLogicalAssetId = (row: {
    id: string;
    member_account_id: string | null;
    access_application_id: string | null;
    member_connection_id: string | null;
  }) => row.member_account_id ?? row.access_application_id ?? row.member_connection_id ?? row.id;

  const pageData = await getTeamAssetPageData({ assetRef, accountId, rootMode });
  if (!pageData) notFound();
  const resolvedAssetId = pageData.assetId;
  const rowIds = pageData.rowIds;
  const assetName = pageData.assetName;
  const rootAssetLabel = rootMode ? 'Root asset' : 'Asset members';

  return (
    <MembersLayout
      backHref={appendAccessContext('/access', hrefContext)}
      description={`${rootAssetLabel} for ${assetName}`}
      addForm={<AssetMemberLookupForm assetId={resolvedAssetId} rootMode={rootMode} />}
      content={
        rowIds.length > 0 ? (
          <MembersCards
            rows={rowIds.map((id) => ({
              id,
              name: assetName,
              description: 'Direct asset access',
              status: 'active',
              actionHref: appendAccessContext(`/access/team?asset=${encodeURIComponent(id)}`, hrefContext),
            }))}
          />
        ) : (
          <EmptyMembers message="No asset members found." />
        )
      }
    >
    </MembersLayout>
  );
}

export default async function TeamPage({ searchParams }: PageProps) {
  const { portfolio, asset, mode, workingProfile, selectedProfile } = await searchParams;
  const [personalAccountId, activeAccountId] = await Promise.all([
    getPersonalAccountId(),
    getActiveAccountId(),
  ]);
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
  });

  if (!accessContext) notFound();

  await logActivity(
    accessContext.selectedProfile,
    activityAction.accessView(),
    'Success',
    undefined,
    accessContext.signedInProfile,
    undefined,
    [{ workingProfile: accessContext.workingProfile }],
  );

  if (asset) {
    return (
      <AssetMembersPage
        assetRef={asset}
        accountId={accessContext.selectedProfile}
        rootMode={mode === 'root'}
        mode={mode}
        workingProfile={workingProfile}
      />
    );
  }

  if (portfolio) {
    const selectedPortfolio = await getAccountPortfolio(accessContext.signedInProfile, portfolio);
    if (!selectedPortfolio) notFound();
    const portfolioHref = (path: string) => appendAccessContext(`${path}?portfolio=${encodeURIComponent(selectedPortfolio.id)}`, {
      selectedProfile: accessContext.selectedProfile,
      mode,
      workingProfile,
    });
    return (
      <div className="grid gap-8">
        <BackButton backsTo={portfolioHref('/access')} />
        <TitleSet level={1} title={`${selectedPortfolio.name} · Members`} subtitle="View and manage members of this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        <CardGroup>
          <CardGroupItem href={portfolioHref('/access/team/add')} iconKey="access" title="Add another member" description="Invite someone to join this portfolio." />
          {selectedPortfolio.members.length ? selectedPortfolio.members.map((member) => {
            const account = member.childAccount;
            const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
            const displayName = account.displayName || name;
            const image = resolveDisplayImage({
              displayImage: account.displayImage,
              accountType: account.accountType,
              gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }),
            });
            return (
              <CardGroupItem
                key={member.id}
                href={portfolioHref(`/access/team/${encodeURIComponent(member.id)}`)}
                leading={<LetterDisplayImage src={image.includes('/_plain_') ? null : image} displayName={displayName} alt={displayName} className="h-11 w-11 shrink-0 rounded-full" />}
                title={name}
                description={`${member.role} · ${member.status}`}
              />
            );
          }) : <CardGroupItem title="No team members in this portfolio" description="Portfolio members will appear here." />}
        </CardGroup>
      </div>
    );
  }

  const portfolios = await getAccountPortfolios(accessContext.selectedProfile);
  const selectedPortfolio = portfolios.find((item) => item.accountId === accessContext.selectedProfile) ?? portfolios[0];

  return (
    <DirectAccountPage
      accountId={accessContext.selectedProfile}
      portfolioId={selectedPortfolio?.id}
      mode={mode}
      workingProfile={workingProfile}
      skipPermissionCheck
    />
  );
}
