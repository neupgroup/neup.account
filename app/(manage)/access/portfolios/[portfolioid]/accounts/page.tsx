import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioSectionPage } from '../../_components/portfolio-section-page';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Accounts' });

/** Lists account assets stored on the requested portfolio. */
export default async function PortfolioAccountsPage({ params }: { params: Promise<{ portfolioid: string }> }) {
  const [{ portfolioid: requestedId }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getSelectedAccountPortfolio(accountId, requestedId);
  if (!portfolio) notFound();

  const accounts = portfolio.assets.filter((asset) => asset.type === 'account' && asset.childAccount);
  return (
    <PortfolioSectionPage
      portfolioId={portfolio.id}
      portfolioName={portfolio.name}
      title="Accounts"
      activePath="accounts"
      showSectionNav={false}
      items={accounts.map((asset) => {
        const account = asset.childAccount!;
        const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
        const displayName = account.displayName || name;
        const profileImage = resolveDisplayImage({
          displayImage: account.displayImage,
          accountType: account.accountType,
          gender: extractGenderFromDetails({
            accountDetails: account.details,
            individualDetails: account.individualProfile?.details,
          }),
        });
        return {
          id: account.id,
          title: name,
          description: account.accountType,
          iconKey: 'building' as const,
          href: `/access/portfolios/${encodeURIComponent(portfolio.id)}/accounts/${encodeURIComponent(account.id)}`,
          profileImage: { src: profileImage, displayName },
          status: asset.status,
        };
      })}
      emptyTitle="No accounts in this portfolio"
      emptyDescription="Accounts added to this portfolio will appear here."
    />
  );
}
