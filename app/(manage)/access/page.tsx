import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { AccessGroupView } from './_components/access-group-view';
import { AccessibleAccountsList } from './_components/accessible-accounts-list';
import { getUserProfile } from '@/services/user';
import { getAccessibleAccounts } from '@/services/manage/accounts';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { getAccountPortfolio, getAccountPortfolios } from '@/services/manage/portfolios';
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
    const accountId = await getPersonalAccountId();
    const selectedPortfolio = accountId ? await getAccountPortfolio(accountId, portfolio) : null;
    return formMetadata({ title: selectedPortfolio ? `Access, ${selectedPortfolio.name}` : 'Access and Controls' });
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
  const activeProfile = await getUserProfile(selectedAccountId);
  if (!activeProfile) notFound();
  const accountName = activeProfile.nameDisplay || [activeProfile.nameFirst, activeProfile.nameLast].filter(Boolean).join(' ').trim() || selectedAccountId;
  const pageDescription = accessContext.isSelf
    ? `Manage the access and controls of your account: ${accountName}.`
    : `Manage the access and control of Account ${accountName}.`;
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
  const portfoliosToShow =
    accessContext.isSelf && accessContext.isWorkingAsSignedIn
      ? await getAccountPortfolios(selectedAccountId)
      : [];
  const directAccountAssets = await getDirectAccountAssets(selectedAccountId);
  const childHrefContext = {
    selectedProfile: selectedAccountId,
    mode,
    workingProfile,
  };

  if (parentPortfolioId) {
    const portfolio = await getAccountPortfolio(accessContext.signedInProfile, parentPortfolioId);
    if (!portfolio) notFound();
    const portfolioHref = (pathname: string) => buildAccessHref(`${pathname}?portfolio=${encodeURIComponent(portfolio.id)}`, childHrefContext);
    const portfolioAccounts = portfolio.assets.filter((asset) => asset.type === 'account').length;
    const portfolioConnections = portfolio.assets.filter((asset) => asset.type === 'connection').length;
    const portfolioApplications = portfolio.assets.filter((asset) => asset.type === 'application').length;

    return (
      <main className="grid gap-8">
        <TitleSet
          level={1}
          title="Access and Controls"
          subtitle={`Manage the access and control of Portfolio ${portfolio.name}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <section className="space-y-2">
          <TitleSet level={2} title="Members" subtitle={`${portfolio.members.length} members in this portfolio.`} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <CardGroup>
            <CardGroupItem href={portfolioHref('/access/team')} iconKey="access" title="Team" description="View and manage portfolio members." />
          </CardGroup>
        </section>
        <section className="space-y-2">
          <TitleSet level={2} title="Assets" subtitle={`${portfolio.assets.length} assets in this portfolio.`} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <CardGroup>
            <CardGroupItem href={portfolioHref('/access/accounts')} iconKey="building" title="Accounts" description={`${portfolioAccounts} ${portfolioAccounts === 1 ? 'account' : 'accounts'} in this portfolio.`} />
            <CardGroupItem href={portfolioHref('/access/connections')} iconKey="appWindow" title="Connections" description={`${portfolioConnections} ${portfolioConnections === 1 ? 'connection' : 'connections'} in this portfolio.`} />
            <CardGroupItem href={portfolioHref('/access/applications')} iconKey="application" title="Applications" description={`${portfolioApplications} ${portfolioApplications === 1 ? 'application' : 'applications'} in this portfolio.`} />
          </CardGroup>
        </section>
        <section className="space-y-2">
          <TitleSet level={2} title="Manage Portfolio" subtitle="Update portfolio details and settings." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <CardGroup>
            <CardGroupItem href={portfolioHref('/access/edit')} iconKey="access" title="Edit details" description="Change the portfolio name and basic details." />
            <CardGroupItem href={portfolioHref('/access/security')} iconKey="verification" title="Security" description="Review who can access this portfolio." />
            <CardGroupItem href={portfolioHref('/access/payments')} iconKey="payment" title="Payments" description="Review payment settings for this portfolio." />
          </CardGroup>
        </section>
        {(showLinkedAccounts || canCreateBrand) && (
          <section className="space-y-2">
            <TitleSet
              level={2}
              title="Link & Create Accounts"
              subtitle="Link other accounts or create a brand account for your profile."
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
                  href={portfolioHref('/access/createAccount?type=brand')}
                  iconKey="building"
                  title="Create Brand Account"
                  description="Set up a new profile for a business or organization."
                />
              )}
            </CardGroup>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="grid gap-8">
      <TitleSet level={1} title="Access and Controls" subtitle={pageDescription} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <AccessGroupView
      showPageTitle={false}
      pageTitle="Access and Controls"
      pageDescription={pageDescription}
      name=""
      membersHref={buildAccessHref('/access/team', childHrefContext)}
      connectionsHref={buildAccessHref('/access/connections', childHrefContext)}
      showMembers={false}
      showConnections={false}
    >
      <section className="space-y-2">
        <TitleSet level={2}
          title="Members"
          subtitle="Manage people who have access to this account."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            href={buildAccessHref('/access/team', childHrefContext)}
            iconKey="access"
            title="Team"
            description="See people who have access to this profile."
          />
        </CardGroup>
      </section>

      <section className="space-y-2">
        <TitleSet level={2}
          title="Assets"
          subtitle={`${directAccountAssets.length} ${directAccountAssets.length === 1 ? 'account' : 'accounts'} attached directly to this account.`}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            href={buildAccessHref('/access/accounts', childHrefContext)}
            iconKey="building"
            title="Accounts"
            description={`${directAccountAssets.length} ${directAccountAssets.length === 1 ? 'account' : 'accounts'} attached to this account, outside portfolios.`}
          />
          <CardGroupItem
            href={buildAccessHref('/access/connections', childHrefContext)}
            iconKey="appWindow"
            title="Application Connections"
            description="See applications connected to this account."
          />
          <CardGroupItem
            href={buildAccessHref('/access/applications', childHrefContext)}
            iconKey="application"
            title="Applications"
            description="View applications attached directly to this account."
          />
        </CardGroup>
      </section>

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

      {accessContext.isSelf && accessContext.isWorkingAsSignedIn && (
        <section className="space-y-2">
          <TitleSet level={2}
            title="Portfolios"
            subtitle="Group accounts, applications, connections, and people under one portfolio."
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          <CardGroup>
            <CardGroupItem
              href="/access/portfolios/new"
              iconKey="access"
              title="Create a portfolio"
              description="Start a portfolio and become its owner."
            />
            {portfoliosToShow.length === 0 ? (
              <CardGroupItem
                iconKey="building"
                title="No portfolios yet"
                description="Portfolios you own or have been added to will appear here."
              />
            ) : (
              portfoliosToShow.map((portfolio) => (
                <CardGroupItem
                  key={portfolio.id}
                  href={`/access?portfolio=${encodeURIComponent(portfolio.id)}`}
                  iconKey="building"
                  title={portfolio.name}
                  description={`${portfolio._count.assets} ${portfolio._count.assets === 1 ? 'asset' : 'assets'} · ${portfolio._count.members} ${portfolio._count.members === 1 ? 'member' : 'members'}`}
                />
              ))
            )}
          </CardGroup>
        </section>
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

/** Shows the access page layout while account and portfolio data is loading. */
export function AccessControlPageSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading access and controls">
      <div className="grid gap-2">
        <div className="h-8 w-56 rounded bg-muted" />
        <div className="h-5 w-96 max-w-full rounded bg-muted/60" />
      </div>
      <section className="grid gap-2">
        <div className="h-7 w-40 rounded bg-muted" />
        <CardGroupSkeleton count={3} />
      </section>
      <section className="grid gap-2">
        <div className="h-7 w-24 rounded bg-muted" />
        <CardGroupSkeleton count={1} />
      </section>
      <section className="grid gap-2">
        <div className="h-7 w-32 rounded bg-muted" />
        <CardGroupSkeleton count={3} />
      </section>
    </main>
  );
}
