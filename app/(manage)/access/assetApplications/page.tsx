import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountApplications } from '@/services/manage/account-assets';
import { canViewFullAssetGroup, getAssetPageMembershipRole } from '@/services/manage/access/asset-page-visibility';

export const metadata: Metadata = formMetadata({ title: 'Account Applications' });

type PageProps = {
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

/** Builds a route while preserving the selected access profile context. */
function buildAccessHref(pathname: string, context: { selectedProfile: string; mode?: string; workingProfile?: string }) {
  const params = new URLSearchParams({ selectedProfile: context.selectedProfile });
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  return `${pathname}?${params.toString()}`;
}

/** Lists application assets attached directly to the selected account. */
export default async function AccountApplicationsPage({ searchParams }: PageProps) {
  const { selectedProfile, mode, workingProfile } = await searchParams;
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
  const canViewAllAssets = canViewFullAssetGroup(membershipRole, accessContext.selectedProfile, accessContext.signedInProfile);
  if (!canViewAllAssets && membershipRole !== 'assistant') notFound();
  const applications = await getDirectAccountApplications(accessContext.selectedProfile, {
    memberAccountId: canViewAllAssets ? undefined : accessContext.signedInProfile,
  });
  const hrefContext = { selectedProfile: accessContext.selectedProfile, mode, workingProfile };

  return (
    <main className="grid gap-6">
      <TitleSet
        level={1}
        title="Applications"
        subtitle="Applications attached directly to this account."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      {applications.length ? (
        <CardGroup>
          {applications.map((asset) => {
            const application = asset.childApplication;
            if (!application) return null;
            return (
              <CardGroupItem
                key={asset.id}
                href={buildAccessHref(`/access/assetApplications/${encodeURIComponent(asset.id)}`, hrefContext)}
                iconKey="application"
                title={application.name}
                description={application.description || `Application · ${asset.status}`}
              />
            );
          })}
        </CardGroup>
      ) : (
        <CardGroup>
          <CardGroupItem
            iconKey="application"
            title="No applications"
            description="Applications owned by this account will appear here."
          />
        </CardGroup>
      )}
    </main>
  );
}

/** Shows the account applications loading state. */
export function AccountApplicationsPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading applications">
      <div className="grid gap-2">
        <div className="h-8 w-56 rounded bg-muted" />
        <div className="h-5 w-full max-w-xl rounded bg-muted/60" />
      </div>
      <CardGroupSkeleton count={3} />
    </main>
  );
}
