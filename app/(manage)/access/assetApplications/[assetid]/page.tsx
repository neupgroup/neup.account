import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountApplication } from '@/services/manage/account-assets';
import { getApplicationAssignmentPolicy } from '@/services/manage/access/access-management';
import { AssetAccessSection } from '../../_components/asset-access-section';
import { formatAccountType } from '@/lib/format-account-type';

export const metadata: Metadata = formMetadata({ title: 'Application Access' });

type PageProps = {
  params: Promise<{ assetid: string }>;
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

/** Builds a route while preserving the selected access profile context. */
function buildAccessHref(pathname: string, context: { selectedProfile: string; mode?: string; workingProfile?: string }) {
  const [basePathname, existingQuery = ''] = pathname.split('?', 2);
  const params = new URLSearchParams(existingQuery);
  params.set('selectedProfile', context.selectedProfile);
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  return `${basePathname}?${params.toString()}`;
}

/** Shows one application asset attached directly to the selected account. */
export default async function AccountApplicationPage({ params, searchParams }: PageProps) {
  const [{ assetid }, { selectedProfile, mode, workingProfile }] = await Promise.all([params, searchParams]);
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
  });
  if (!accessContext) notFound();

  const asset = await getDirectAccountApplication(accessContext.selectedProfile, assetid);
  if (!asset?.childApplication) notFound();
  const application = asset.childApplication;
  const hrefContext = { selectedProfile: accessContext.selectedProfile, mode, workingProfile };
  const assignmentPolicy = await getApplicationAssignmentPolicy(accessContext.selectedProfile, asset.id);
  const members = new Map<string, { name: string; accountType: string; roles: Set<string> }>();

  for (const grant of asset.accessRows) {
    const member = members.get(grant.memberAccount.id) ?? {
      name: grant.memberAccount.displayName || 'Account',
      accountType: grant.memberAccount.accountType,
      roles: new Set<string>(),
    };
    if (grant.role.name) member.roles.add(grant.role.name);
    members.set(grant.memberAccount.id, member);
  }

  return (
    <main className="grid gap-6">
      <BackButton backsTo={buildAccessHref('/access/assetApplications', hrefContext)} />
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
      <AssetAccessSection
        members={Array.from(members.entries()).map(([id, member]) => ({
          id,
          name: member.name,
          description: `${formatAccountType(member.accountType)}${member.roles.size ? ` · ${Array.from(member.roles).join(', ')}` : ''}`,
          href: buildAccessHref(`/access/assignment?account=${encodeURIComponent(id)}`, hrefContext),
        }))}
        description="Accounts with an active grant for this application."
        canManage={Boolean(assignmentPolicy.actorRole)}
        manageHref={buildAccessHref(`/access/assignment?assetApplication=${encodeURIComponent(asset.id)}`, hrefContext)}
      />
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
