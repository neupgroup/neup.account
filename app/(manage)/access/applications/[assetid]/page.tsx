import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountApplication } from '@/services/manage/account-assets';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioAssetAccess } from '@/services/manage/portfolios/member-access';

export const metadata: Metadata = formMetadata({ title: 'Application Access' });

type PageProps = {
  params: Promise<{ assetid: string }>;
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string; portfolio?: string }>;
};

/** Builds a route while preserving the selected access profile context. */
function buildAccessHref(pathname: string, context: { selectedProfile: string; mode?: string; workingProfile?: string; portfolio?: string }) {
  const params = new URLSearchParams({ selectedProfile: context.selectedProfile });
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  if (context.portfolio) params.set('portfolio', context.portfolio);
  return `${pathname}?${params.toString()}`;
}

/** Shows one application asset attached directly to the selected account. */
export default async function AccountApplicationPage({ params, searchParams }: PageProps) {
  const [{ assetid }, { selectedProfile, mode, workingProfile, portfolio: portfolioId }] = await Promise.all([params, searchParams]);
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
  });
  if (!accessContext) notFound();

  if (portfolioId) {
    const personalAccountId = await getPersonalAccountId();
    const portfolio = personalAccountId ? await getAccountPortfolio(personalAccountId, portfolioId) : null;
    if (!portfolio) notFound();
    const asset = portfolio.assets.find((entry) => entry.id === assetid && entry.type === 'application');
    if (!asset?.childApplication) notFound();
    const grants = await getPortfolioAssetAccess(portfolio.id, asset.id);
    const memberRoles = new Map<string, string[]>();
    for (const grant of grants) {
      const roles = memberRoles.get(grant.memberId) ?? [];
      roles.push(grant.roleName || grant.role.name);
      memberRoles.set(grant.memberId, roles);
    }
    const activeMembers = portfolio.members.filter((member) => member.status === 'active' && memberRoles.has(member.id));
    const caller = portfolio.members.find((member) => member.childAccount.id === accessContext.signedInProfile && member.status === 'active');
    const canManage = portfolio.accountId === accessContext.signedInProfile || caller?.role === 'owner' || caller?.role === 'manager';
    const hrefContext = { selectedProfile: accessContext.selectedProfile, mode, workingProfile, portfolio: portfolio.id };

    return (
      <main className="grid gap-6">
        <BackButton backsTo={buildAccessHref('/access/applications', hrefContext)} />
        <TitleSet level={1} title="Application Access" subtitle={`Application access for ${asset.childApplication.name}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        <CardGroup>
          <CardGroupItem
            leading={asset.childApplication.icon ? <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted/40"><Image src={asset.childApplication.icon} alt={`${asset.childApplication.name} application icon`} width={44} height={44} unoptimized className="h-full w-full object-cover" /></span> : undefined}
            iconKey={asset.childApplication.icon ? undefined : 'application'}
            title={asset.childApplication.name}
            description={asset.childApplication.description || `Application · ${asset.status}`}
            className="!cursor-default"
          />
        </CardGroup>
        {canManage && <CardGroup><CardGroupItem href={buildAccessHref(`/access/applications/${encodeURIComponent(asset.id)}/assign`, hrefContext)} iconKey="access" title="Assign members" description="Grant this application to active portfolio members." /></CardGroup>}
        <section className="grid gap-3" aria-label="Application members">
          <TitleSet level={2} title="Members" subtitle="Portfolio members with active access to this application." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <CardGroup>
            {activeMembers.length ? activeMembers.map((member) => {
              const account = member.childAccount;
              const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Portfolio member';
              return <CardGroupItem key={member.id} iconKey="access" title={name} description={`Has access · ${(memberRoles.get(member.id) ?? []).join(', ')}`} />;
            }) : <CardGroupItem title="No members assigned" description="Members assigned to this application will appear here." />}
          </CardGroup>
        </section>
      </main>
    );
  }

  const asset = await getDirectAccountApplication(accessContext.selectedProfile, assetid);
  if (!asset?.childApplication) notFound();
  const application = asset.childApplication;
  const hrefContext = { selectedProfile: accessContext.selectedProfile, mode, workingProfile };
  const members = new Map<string, { name: string; accountType: string; roles: Set<string> }>();

  for (const grant of asset.accessRows) {
    const member = members.get(grant.memberAccount.id) ?? {
      name: grant.memberAccount.displayName || 'Account',
      accountType: grant.memberAccount.accountType,
      roles: new Set<string>(),
    };
    if (grant.roleName) member.roles.add(grant.roleName);
    members.set(grant.memberAccount.id, member);
  }

  return (
    <main className="grid gap-6">
      <BackButton backsTo={buildAccessHref('/access/applications', hrefContext)} />
      <TitleSet
        level={1}
        title="Application Access"
        subtitle={`Application access for ${application.name}.`}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <CardGroup>
        <CardGroupItem
          leading={application.icon ? (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted/40">
              <Image src={application.icon} alt={`${application.name} application icon`} width={44} height={44} unoptimized className="h-full w-full object-cover" />
            </span>
          ) : undefined}
          iconKey={application.icon ? undefined : 'application'}
          title={application.name}
          description={application.description || `Application · ${asset.status}`}
          className="!cursor-default"
        />
      </CardGroup>
      <section className="grid gap-3" aria-label="Accounts with application access">
        <TitleSet
          level={2}
          title="Accounts with access"
          subtitle="Accounts with an active grant for this application."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          {members.size ? Array.from(members.entries()).map(([id, member]) => (
            <CardGroupItem
              key={id}
              iconKey="access"
              title={member.name}
              description={`${member.accountType}${member.roles.size ? ` · ${Array.from(member.roles).join(', ')}` : ''}`}
            />
          )) : (
            <CardGroupItem title="No accounts assigned" description="Accounts assigned to this application will appear here." />
          )}
        </CardGroup>
      </section>
    </main>
  );
}

/** Shows the account application detail loading state. */
export function AccountApplicationPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading application access">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-5 w-80 max-w-full rounded bg-muted/60" />
      </div>
      <div className="h-20 rounded-xl border bg-muted/40" />
      <div className="grid gap-2"><div className="h-7 w-44 rounded bg-muted" /><div className="h-20 rounded-xl border bg-muted/40" /></div>
    </main>
  );
}
