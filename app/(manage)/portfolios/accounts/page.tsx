import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioSectionPage } from '../_components/portfolio-section-page';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Accounts' });

/** Lists account assets from the selected or primary portfolio. */
export default async function PortfolioAccountsPage({ searchParams }: { searchParams: Promise<{ portfolio?: string }> }) {
  const [{ portfolio: requestedId }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getSelectedAccountPortfolio(accountId, requestedId);
  if (!portfolio) notFound();

  const accounts = portfolio.assets.filter((asset) => asset.type === 'account' && asset.childAccount);
  return (
    <PortfolioSectionPage
      portfolioId={portfolio.id}
      portfolioName={portfolio.name}
      title="Accounts"
      activePath="/portfolios/accounts"
      items={accounts.map((asset) => {
        const account = asset.childAccount!;
        const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
        return { id: asset.id, title: name, description: `${account.accountType} · ${asset.status}`, iconKey: 'building' as const };
      })}
      emptyTitle="No accounts in this portfolio"
      emptyDescription="Accounts added to this portfolio will appear here."
    />
  );
}
