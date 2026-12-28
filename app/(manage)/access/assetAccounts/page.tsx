import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { getUserProfile } from '@/services/user';
import { AccountAssetsList } from './accounts-page-view';
import { canViewFullAssetGroup, getAssetPageMembershipRole } from '@/services/manage/access/asset-page-visibility';

export const metadata: Metadata = formMetadata({ title: 'Account Assets' });

type PageProps = {
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

/** Builds a route while preserving the selected access profile context. */
function buildAccessHref(
  pathname: string,
  context: { selectedProfile: string; mode?: string; workingProfile?: string },
) {
  const params = new URLSearchParams({ selectedProfile: context.selectedProfile });
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  return `${pathname}?${params.toString()}`;
}

/** Shows account assets owned directly by the selected account. */
export default async function AccountAssetsPage({ searchParams }: PageProps) {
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
  const accountAssets = await getDirectAccountAssets(accessContext.selectedProfile, {
    memberAccountId: canViewAllAssets ? undefined : accessContext.signedInProfile,
  });
  const selectedAccountProfile = await getUserProfile(accessContext.selectedProfile);
  const canAddOwnAccountAsAsset = accessContext.selectedProfile === accessContext.signedInProfile
    && selectedAccountProfile?.accountType === 'individual'
    && !accountAssets.some((asset) => asset.childAccount?.id === accessContext.selectedProfile);
  const hrefContext = {
    selectedProfile: accessContext.selectedProfile,
    mode,
    workingProfile,
  };

  return (
    <main className="grid gap-6">
      <BackButton backsTo={buildAccessHref('/access', hrefContext)} />
      <TitleSet
        level={1}
        title="Account Assets"
        subtitle="Accounts attached directly to this account."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <AccountAssetsList
        assets={accountAssets}
        addOwnAccountId={canAddOwnAccountAsAsset ? accessContext.selectedProfile : undefined}
        hrefForAsset={(assetId) => buildAccessHref(`/access/assetAccounts/${encodeURIComponent(assetId)}`, hrefContext)}
      />
    </main>
  );
}
