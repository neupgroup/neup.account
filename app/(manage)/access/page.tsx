import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import prisma from '@neup/core/database/prisma';
import { AccessGroupView } from './_components/access-group-view';
import { AccessibleAccountsList } from './_components/accessible-accounts-list';
import { getUserProfile } from '@/services/user';
import { getAccessibleAccounts } from '@/services/manage/accounts';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { logActivity } from '@/services/log-actions';
import { activityAction } from '@/services/activity-action';

type PageProps = {
  searchParams: Promise<{ portfolio?: string; selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { portfolio, selectedProfile } = await searchParams;

  if (portfolio) {
    return formMetadata({ title: 'Access, Not Found' });
  }

  if (selectedProfile) {
    const profile = await getUserProfile(selectedProfile);
    const accountName =
      profile?.nameDisplay ||
      [profile?.nameFirst, profile?.nameLast].filter(Boolean).join(' ').trim() ||
      selectedProfile;
    return formMetadata({ title: `Access, ${accountName}'s Account` });
  }

  return formMetadata({ title: 'Access and Controls' });
}

function buildAccessHref(
  pathname: string,
  context: {
    selectedProfile?: string;
    mode?: string;
    workingProfile?: string;
  },
) {
  const [basePathname, query = ''] = pathname.split('?', 2);
  const existingParams = new URLSearchParams(query);
  const params = new URLSearchParams();

  existingParams.forEach((value, key) => {
    params.append(key, value);
  });
  if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);

  const nextQuery = params.toString();
  return nextQuery ? `${basePathname}?${nextQuery}` : basePathname;
}

export default async function AccessControlPage({ searchParams }: PageProps) {
  const {
    portfolio: parentPortfolioId,
    selectedProfile,
    mode,
    workingProfile,
  } = await searchParams;

  if (parentPortfolioId) {
    notFound();
  }

  let accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
  });

  if (!accessContext) {
    const personalAccountId = await getPersonalAccountId();
    if (
      !personalAccountId ||
      (selectedProfile && selectedProfile !== personalAccountId) ||
      (workingProfile && workingProfile !== personalAccountId)
    ) {
      notFound();
    }
    accessContext = {
      signedInProfile: personalAccountId,
      workingProfile: personalAccountId,
      selectedProfile: personalAccountId,
      permissions: [],
      isSelf: true,
      isWorkingAsSignedIn: true,
      accessMode: 'self',
    };
  }

  const selectedAccountId = accessContext.selectedProfile;
  await logActivity(
    selectedAccountId,
    activityAction.accessView(),
    'Success',
    undefined,
    accessContext.signedInProfile,
    undefined,
    [{ workingProfile: accessContext.workingProfile }],
  );
  const [activeProfile, portfolios] = await Promise.all([
    getUserProfile(selectedAccountId),
    prisma.portfolio.findMany({
      where: { accountId: selectedAccountId },
      select: { id: true, name: true },
      orderBy: { createdOn: 'asc' },
    }),
  ]);
  if (!activeProfile) notFound();
  const accountName = activeProfile.nameDisplay || [activeProfile.nameFirst, activeProfile.nameLast].filter(Boolean).join(' ').trim() || selectedAccountId;
  const profileName = activeProfile?.nameDisplay || [activeProfile?.nameFirst, activeProfile?.nameLast].filter(Boolean).join(' ').trim() || 'Your';
  const canViewTeam = true;
  const canViewConnections = true;
  const showLinkedAccounts = true;
  const canCreateBrand = accessContext.isSelf && activeProfile?.accountType === 'individual';
  const canCreateDependent = canCreateBrand;
  const canViewManageAccounts = canCreateBrand || accessContext.isSelf;
  const canViewFamily = activeProfile?.accountType === 'individual' || activeProfile?.accountType === 'dependent';
  const canViewInvitations = true;
  const canBlockUsers = true;
  const accountsToShow =
    canViewManageAccounts && accessContext.isSelf && accessContext.isWorkingAsSignedIn
      ? await getAccessibleAccounts()
      : [];
  const childHrefContext = {
    selectedProfile: selectedAccountId,
    mode,
    workingProfile,
  };

  return (
    <main className="grid gap-8">
      <TitleSet level={1} title="Access and Controls" subtitle="Manage your account or brand accounts using the portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <CardGroup>
        {portfolios.length > 0 ? portfolios.map((portfolio) => (
          <CardGroupItem key={portfolio.id} iconKey="building" title={portfolio.name} />
        )) : (
          <CardGroupItem iconKey="building" title={`${profileName}'s Portfolio`} />
        )}
      </CardGroup>
      <AccessGroupView
      showPageTitle={false}
      pageTitle="Access and Controls"
      pageDescription="Manage your account or brand accounts using the portfolio."
      name={accountName}
      description="Direct access grants on this account."
      membersHref={buildAccessHref('/access/team', childHrefContext)}
      connectionsHref={buildAccessHref('/access/connections', childHrefContext)}
      applicationsHref={buildAccessHref('/access/applications', childHrefContext)}
      showMembers={canViewTeam}
      showConnections={canViewConnections}
    >
      {(showLinkedAccounts || canCreateBrand) && (
        <div className="space-y-2">
          <TitleSet level={2}
            title="Link & Create Accounts"
            subtitle="Add new brand or dependent accounts to your profile."
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          <CardGroup>
            {showLinkedAccounts && (
              <CardGroupItem
                href={buildAccessHref('/access/link', childHrefContext)}
                iconKey="access"
                title="Link Other Accounts"
                description="Connect third-party platforms like WhatsApp."
              />
            )}
            {canCreateBrand && (
              <CardGroupItem
                href={buildAccessHref('/access/createAccount?type=brand', childHrefContext)}
                iconKey="building"
                title="Create Brand Account"
                description="Set up a new profile for a business or organization."
              />
            )}
            {canCreateDependent && (
              <CardGroupItem
                href={buildAccessHref('/access/createAccount?type=dependent', childHrefContext)}
                iconKey="access"
                title="Create Dependent Account"
                description="Create and manage an account for a family member."
              />
            )}
          </CardGroup>
        </div>
      )}

      {canViewManageAccounts && accessContext.isSelf && accessContext.isWorkingAsSignedIn && (
        <div className="space-y-2">
          <TitleSet level={2}
            title="Manage Accounts"
            subtitle="Switch to another account you have access to."
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          {accountsToShow.length > 0 ? (
            <AccessibleAccountsList accounts={accountsToShow} />
          ) : (
            <CardGroup>
              <CardGroupItem title="No other accounts found" description="There are no additional accounts available to your profile." />
            </CardGroup>
          )}
        </div>
      )}

      {(canViewFamily || canViewInvitations || canBlockUsers) && (
        <div className="space-y-2">
          <TitleSet level={2}
            title="People & Sharing"
            subtitle="Manage your requests, family, and blocked users."
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          <CardGroup>
            {canViewFamily && (
              <CardGroupItem
                href={buildAccessHref('/access/family', childHrefContext)}
                iconKey="access"
                title="Family Sharing"
                description="Manage your family group and shared subscriptions."
              />
            )}
            {canViewInvitations && (
              <CardGroupItem
                href={buildAccessHref('/access/invitations', childHrefContext)}
                iconKey="requests"
                title="Invitations"
                description="Accept or reject requests from other users."
              />
            )}
            {canBlockUsers && (
              <CardGroupItem
                href={buildAccessHref('/access/blocked', childHrefContext)}
                iconKey="access"
                title="Blocked Users"
                description="Manage users you have blocked or restricted."
              />
            )}
          </CardGroup>
        </div>
      )}
      </AccessGroupView>
    </main>
  );
}
