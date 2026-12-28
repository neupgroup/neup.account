import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { BackButton } from '@neup/components/elements/backButton';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountAsset } from '@/services/manage/account-assets';
import { AssetAccessSection } from '../../_components/asset-access-section';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { formatAccountType } from '@/lib/format-account-type';
import { getUserProfile } from '@/services/user';
import { canRemoveAssetFromGroup, removeDirectAccountAsset } from '@/services/manage/access/ui-actions';
import { RemoveMemberButton } from '../../_components/remove-member-button';
import { Card, CardContent } from '@neup/components/ui/card';

export const metadata: Metadata = formMetadata({ title: 'Account Asset' });

type PageProps = { params: Promise<{ accountsid: string }>; searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }> };
type DirectAccountAsset = NonNullable<Awaited<ReturnType<typeof getDirectAccountAsset>>>;
type AccountAssetRecord = Omit<DirectAccountAsset, 'accessRows'> & { accessRows?: DirectAccountAsset['accessRows'] };

/** Shows one account asset owned by the selected account. */
export default async function AccountAssetDetailPage({ params, searchParams }: PageProps) {
  const [{ accountsid: assetId }, { selectedProfile, mode, workingProfile }] = await Promise.all([params, searchParams]);
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: [],
    allowManagedAccountGrant: true,
    allowTeamManagementRole: true,
    allowAssistantTeamRole: true,
  });
  if (!accessContext) notFound();
  const asset: AccountAssetRecord | null = await getDirectAccountAsset(accessContext.selectedProfile, assetId);
  const account = asset?.childAccount;
  if (!asset || !account) notFound();
  const [groupProfile, canRemoveAsset] = await Promise.all([
    getUserProfile(accessContext.selectedProfile),
    canRemoveAssetFromGroup(assetId, accessContext.signedInProfile),
  ]);
  const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const displayName = account.displayName || name;
  const image = resolveDisplayImage({ displayImage: account.displayImage, accountType: account.accountType, gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }) });
  const hrefContext = new URLSearchParams();
  if (selectedProfile) hrefContext.set('selectedProfile', selectedProfile);
  if (mode) hrefContext.set('mode', mode);
  if (workingProfile) hrefContext.set('workingProfile', workingProfile);
  const query = hrefContext.toString();
  const assignedAccounts = (asset.accessRows ?? []).map((grant) => ({
        id: grant.id,
        name: grant.memberAccount.displayName || 'Account',
        description: `${formatAccountType(grant.memberAccount.accountType)} · ${grant.role.name || 'Assigned'}`,
        href: `/access/assignment?asset_id=${encodeURIComponent(asset.id)}&member_id=${encodeURIComponent(grant.memberId)}${query ? `&${query}` : ''}`,
      }));
  const assignHref = `/access/assignment?asset_id=${encodeURIComponent(asset.id)}${query ? `&${query}` : ''}`;
  const groupName = groupProfile?.brandName || groupProfile?.nameDisplay || groupProfile?.displayName || 'account';
  const removeLabel = accessContext.signedInProfile === accessContext.selectedProfile
    ? 'Remove from your group'
    : `Remove from ${groupName} group`;
  const accountsHref = `/access/assetAccounts${query ? `?${query}` : ''}`;
  return <main className="grid gap-6">
    <BackButton backsTo={`/access/assetAccounts${query ? `?${query}` : ''}`} />
    <header className="flex items-center gap-4"><LetterDisplayImage src={image.includes('/_plain_') ? null : image} displayName={displayName} alt={displayName} className="h-14 w-14 shrink-0 rounded-full" /><TitleSet level={1} title={name} subtitle={formatAccountType(account.accountType)} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /></header>
    <section className="grid gap-2"><TitleSet level={2} title="Account access" subtitle="This account is attached directly as an asset." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" /><CardGroup><CardGroupItem title="Status" description={asset.status} iconKey="access" /><CardGroupItem title="Account type" description={formatAccountType(account.accountType)} iconKey="building" /></CardGroup></section>
    {canRemoveAsset && <OwnerAssetRemovalCard label={removeLabel} action={removeDirectAccountAsset.bind(null, { assetId: asset.id, selectedAccountId: accessContext.selectedProfile })} redirectTo={accountsHref} />}
    <AssetAccessSection
      members={assignedAccounts}
      description="Accounts with an active grant for this account."
      canManage
      manageHref={assignHref}
    />
  </main>;
}

/** Shows the owner-only action for detaching an account from its group. */
function OwnerAssetRemovalCard({ label, action, redirectTo }: { label: string; action: () => Promise<{ success: boolean; error?: string }>; redirectTo: string }) {
  return <Card><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">Remove account from group</p><p className="text-sm text-muted-foreground">The account will become its own group, with you as an owner. Its existing members will remain.</p></div><RemoveMemberButton label={label} confirmTitle={label} confirmDescription="This account will be detached from this group and get a new self asset in its own group. Existing members will remain. You will be added as an owner, and access to this account through the old group will be removed." action={action} redirectTo={redirectTo} /></CardContent></Card>;
}

/** Shows the account asset layout while account data loads. */
export function AccountAssetDetailPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-14 w-64 rounded bg-muted" /><div className="h-20 rounded-xl bg-muted/60" /></main>; }
