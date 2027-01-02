import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { AccessGroupView } from './_components/access-group-view';
import { AccessibleAccountsList } from './_components/accessible-accounts-list';
import { getUserProfile } from '@/services/user';
import { getAccessibleAccounts } from '@/services/manage/accounts';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { logActivity } from '@/services/activity/log';
import { activityAction } from '@/services/activity/format';

type PageProps = {
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { selectedProfile } = await searchParams;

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
    selectedProfile,
    mode,
    workingProfile,
  } = await searchParams;

  let accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
    allowTeamManagementRole: true,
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
  const isWorkingOnOwnAccount = accessContext.workingProfile === accessContext.signedInProfile;
  const accountGroupDescription = isWorkingOnOwnAccount
    ? 'View all the accounts created from your group.'
    : `View all the accounts created from ${accountName}'s group.`;
  const pageDescription = accessContext.isSelf
    ? `Manage the access and controls of your account: ${accountName}.`
    : `Manage the access and control of Account ${accountName}.`;
  const canCreateBrand = accessContext.isSelf && activeProfile?.accountType === 'individual';
  const canViewManageAccounts = canCreateBrand || accessContext.isSelf;
  const canViewFamily = activeProfile?.accountType === 'individual' || activeProfile?.accountType === 'dependent';
  const canViewInvitations = true;
  const canBlockUsers = true;
  const accountsToShow =
    canViewManageAccounts && accessContext.isSelf && accessContext.isWorkingAsSignedIn
      ? await getAccessibleAccounts(accessContext.workingProfile ?? accessContext.signedInProfile)
      : [];
  const directAccountAssets = await getDirectAccountAssets(selectedAccountId);
  const childHrefContext = {
    selectedProfile: selectedAccountId,
    mode,
    workingProfile,
  };

  return (
    <main className="grid gap-8">
      <TitleSet level={1} title="Access and Controls" subtitle={pageDescription} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <AccessGroupView
      showPageTitle={false}
      pageTitle="Access and Controls"
      pageDescription={pageDescription}
      name=""
      membersHref={buildAccessHref('/access/memberTeam', childHrefContext)}
      connectionsHref={buildAccessHref('/access/assetConnections', childHrefContext)}
      showMembers={false}
      showConnections={false}
    >
      <section className="space-y-2">
        <TitleSet level={2}
          title="Assets and Team"
          subtitle="View the accounts, applications, connections, and team members in this group."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            href={buildAccessHref('/access/assetAccounts', childHrefContext)}
            iconKey="building"
            title="Accounts"
            description={accountGroupDescription}
          />
          <CardGroupItem
            href={buildAccessHref('/access/assetApplications', childHrefContext)}
            iconKey="application"
            title="Applications"
            description="View applications attached directly to this account."
          />
          <CardGroupItem
            href={buildAccessHref('/access/assetConnections', childHrefContext)}
            iconKey="appWindow"
            title="Application Connections"
            description="See applications connected to this account."
          />
          <CardGroupItem
            href={buildAccessHref('/access/memberTeam', childHrefContext)}
            iconKey="access"
            title="Team Members"
            description="See people who have access to this profile."
          />
        </CardGroup>
      </section>

      {canViewManageAccounts && accessContext.isSelf && accessContext.isWorkingAsSignedIn && (
        <div className="space-y-2">
          <TitleSet level={2}
            title="Accounts and Groups"
            subtitle="Create accounts, manage accounts you can access, and view your groups."
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          <AccessibleAccountsList
            accounts={accountsToShow}
            leadingItems={accessContext.isSelf ? [
              ...(canCreateBrand ? [
                <CardGroupItem
                  key="create-brand-account"
                  href={buildAccessHref('/access/createAccount?type=brand', childHrefContext)}
                  iconKey="building"
                  title="Create Brand Account"
                  description="Set up a new profile for a business or organization."
                />,
                <CardGroupItem
                  key="create-dependent-account"
                  href={buildAccessHref('/access/createAccount?type=dependent', childHrefContext)}
                  iconKey="access"
                  title="Create Dependent Account"
                  description="Create and manage an account for a family member."
                />
              ] : []),
                <CardGroupItem
                  key="groups-and-team"
                  href={buildAccessHref('/access/groups', childHrefContext)}
                  iconKey="access"
                  title="Groups and Team"
                  description="View the groups you have joined and their teams."
                />
            ] : []}
            emptyItem={<CardGroupItem title="No other accounts found" description="There are no additional accounts available to your profile." />}
          />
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

/** Shows the access page layout while account data is loading. */
export function AccessControlPageSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading access and controls">
      <TitleSet
        level={1}
        title="Access and Controls"
        subtitle="Manage the access and controls of your account."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Assets and Team"
          subtitle="View the accounts, applications, connections, and team members in this group."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={4} />
      </section>
      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Accounts and Groups"
          subtitle="Create accounts, manage accounts you can access, and view your groups."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={3} />
      </section>
      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="People & Sharing"
          subtitle="Manage your requests, family, and blocked users."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={3} />
      </section>
    </main>
  );
}
