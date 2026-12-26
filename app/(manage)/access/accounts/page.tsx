import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { AccountAssetsList } from './accounts-page-view';

export const metadata: Metadata = formMetadata({ title: 'Account Assets' });

type PageProps = {
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string; portfolio?: string }>;
};

/** Builds a route while preserving the selected access profile context. */
function buildAccessHref(
  pathname: string,
  context: { selectedProfile: string; mode?: string; workingProfile?: string; portfolio?: string },
) {
  const params = new URLSearchParams({ selectedProfile: context.selectedProfile });
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  if (context.portfolio) params.set('portfolio', context.portfolio);
  return `${pathname}?${params.toString()}`;
}

/** Shows account assets attached directly to the selected account, excluding portfolio assets. */
export default async function AccountAssetsPage({ searchParams }: PageProps) {
  const { selectedProfile, mode, workingProfile, portfolio: portfolioId } = await searchParams;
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
    const accounts = portfolio.assets.filter((asset) => asset.type === 'account' && asset.childAccount);
    const context = { selectedProfile: accessContext.selectedProfile, mode, workingProfile, portfolio: portfolio.id };
    return (
      <main className="grid gap-6">
        <TitleSet level={1} title={`${portfolio.name} · Accounts`} subtitle="Accounts added to this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        {accounts.length ? (
          <CardGroup>
            {accounts.map((asset) => {
              const account = asset.childAccount!;
              const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
              const displayName = account.displayName || name;
              const profileImage = resolveDisplayImage({
                displayImage: account.displayImage,
                accountType: account.accountType,
                gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }),
              });
              return (
                <CardGroupItem
                  key={asset.id}
                  href={buildAccessHref(`/access/accounts/${encodeURIComponent(account.id)}`, context)}
                  leading={<LetterDisplayImage src={profileImage.includes('/_plain_') ? null : profileImage} displayName={displayName} alt={displayName} className="h-11 w-11 shrink-0 rounded-full" />}
                  title={name}
                  description={`${account.accountType} · ${asset.status}`}
                />
              );
            })}
          </CardGroup>
        ) : (
          <CardGroup><CardGroupItem title="No accounts in this portfolio" description="Accounts added to this portfolio will appear here." /></CardGroup>
        )}
      </main>
    );
  }

  const accountAssets = await getDirectAccountAssets(accessContext.selectedProfile);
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
        subtitle="Accounts attached directly to this account. Accounts added through portfolios are not shown here."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <AccountAssetsList assets={accountAssets} />
    </main>
  );
}
