import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { BackButton } from '@neup/components/elements/backButton';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountAsset } from '@/services/manage/account-assets';
import { getPortfolioAssetAccess } from '@/services/manage/portfolios/member-access';
import { AssetAccessSection } from '../../_components/asset-access-section';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { RemoveMemberButton } from '../../_components/remove-member-button';
import { removePortfolioAccountAsset } from '@/services/manage/portfolios/asset-actions';

export const metadata: Metadata = formMetadata({ title: 'Account Asset' });

type PageProps = { params: Promise<{ accountsid: string }>; searchParams: Promise<{ portfolio?: string; selectedProfile?: string; mode?: string; workingProfile?: string }> };
type DirectAccountAsset = NonNullable<Awaited<ReturnType<typeof getDirectAccountAsset>>>;
type AccountAssetRecord = Omit<DirectAccountAsset, 'accessRows'> & { accessRows?: DirectAccountAsset['accessRows'] };

/** Shows one account asset in the selected portfolio. */
export default async function AccountAssetDetailPage({ params, searchParams }: PageProps) {
  const [{ accountsid: assetId }, { portfolio: portfolioId, selectedProfile, mode, workingProfile }, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId) notFound();
  let portfolio: Awaited<ReturnType<typeof getAccountPortfolio>> = null;
  let asset: AccountAssetRecord | null = null;
  if (portfolioId) {
    portfolio = await getAccountPortfolio(accountId, portfolioId);
    asset = portfolio?.assets.find((entry) => entry.type === 'account' && (entry.id === assetId || entry.childAccount?.id === assetId)) ?? null;
  } else {
    const accessContext = await resolveAccessProfileContext({ selectedProfile, workingProfile, requiredPermissions: [], allowManagedAccountGrant: true });
    if (!accessContext) notFound();
    asset = await getDirectAccountAsset(accessContext.selectedProfile, assetId);
  }
  const account = asset?.childAccount;
  if (!asset || !account) notFound();
  const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const displayName = account.displayName || name;
  const image = resolveDisplayImage({ displayImage: account.displayImage, accountType: account.accountType, gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }) });
  const actor = portfolio?.members.find((member) => member.childAccount.id === accountId && member.status === 'active');
  const canManage = portfolio ? portfolio.accountId === accountId || actor?.role === 'owner' || actor?.role === 'manager' : true;
  const hrefContext = new URLSearchParams();
  if (selectedProfile) hrefContext.set('selectedProfile', selectedProfile);
  if (mode) hrefContext.set('mode', mode);
  if (workingProfile) hrefContext.set('workingProfile', workingProfile);
  const query = hrefContext.toString();
  const portfolioMembers = portfolio?.members ?? [];
  const selectedPortfolioId = portfolio?.id;
  const assignedAccounts = portfolio
    ? await getPortfolioAssetAccess(portfolio.id, asset.id).then((grants) => grants.flatMap((grant) => {
        const member = portfolioMembers.find((entry) => entry.id === grant.memberId && entry.status === 'active');
        return member ? [{ id: member.id, name: member.childAccount.brandProfile?.brandName || member.childAccount.displayName || 'Account', description: `${member.childAccount.accountType} · ${grant.roleName || grant.role.name}`, href: `/access/team/${encodeURIComponent(member.id)}?portfolio=${encodeURIComponent(selectedPortfolioId ?? '')}` }] : [];
      }))
    : (asset.accessRows ?? []).map((grant) => ({
        id: grant.id,
        name: grant.memberAccount.displayName || 'Account',
        description: `${grant.memberAccount.accountType} · ${grant.roleName || 'Assigned'}`,
        href: `/access/assign?account=${encodeURIComponent(grant.memberAccount.id)}${query ? `&${query}` : ''}`,
      }));
  const assignHref = portfolio
    ? `/access/assign?portfolio=${encodeURIComponent(portfolio.id)}&assetAccount=${encodeURIComponent(account.id)}${query ? `&${query}` : ''}`
    : `/access/team?asset=${encodeURIComponent(account.id)}${query ? `&${query}` : ''}`;
  return <main className="grid gap-6">
    <BackButton backsTo={portfolio ? `/access/accounts?portfolio=${encodeURIComponent(portfolio.id)}` : `/access/accounts${query ? `?${query}` : ''}`} />
    <header className="flex items-center gap-4"><LetterDisplayImage src={image.includes('/_plain_') ? null : image} displayName={displayName} alt={displayName} className="h-14 w-14 shrink-0 rounded-full" /><TitleSet level={1} title={name} subtitle={`${portfolio ? `${portfolio.name} · ` : ''}${account.accountType}`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /></header>
    <section className="grid gap-2"><TitleSet level={2} title={portfolio ? 'Portfolio access' : 'Account access'} subtitle={portfolio ? 'This account is included in the portfolio as an asset.' : 'This account is attached directly as an asset.'} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" /><CardGroup><CardGroupItem title="Status" description={asset.status} iconKey="access" /><CardGroupItem title="Account type" description={account.accountType} iconKey="building" /></CardGroup></section>
    <AssetAccessSection
      members={assignedAccounts}
      description={portfolio ? 'Portfolio members with an active grant for this account.' : 'Accounts with an active grant for this account.'}
      canManage={canManage}
      manageHref={assignHref}
    />
    {canManage && portfolio && <section className="grid gap-3"><TitleSet level={2} title="Manage account asset" subtitle="Remove this account from the portfolio." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" /><div className="flex flex-wrap gap-2"><RemoveMemberButton label="Remove from the portfolio" confirmTitle="Remove account from portfolio?" confirmDescription={`This moves ${displayName} from ${portfolio.name} to your account.`} action={removePortfolioAccountAsset.bind(null, portfolio.id, asset.id)} redirectTo={`/access/accounts?portfolio=${encodeURIComponent(portfolio.id)}`} /></div></section>}
  </main>;
}

/** Shows the account asset layout while portfolio data loads. */
export function AccountAssetDetailPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-14 w-64 rounded bg-muted" /><div className="h-20 rounded-xl bg-muted/60" /></main>; }
