import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioSectionPage } from '../_components/portfolio-section-page';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Connections' });

/** Lists connection assets from the selected or primary portfolio. */
export default async function PortfolioConnectionsPage({ searchParams }: { searchParams: Promise<{ portfolio?: string }> }) {
  const [{ portfolio: requestedId }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getSelectedAccountPortfolio(accountId, requestedId);
  if (!portfolio) notFound();

  const connections = portfolio.assets.filter((asset) => asset.type === 'connection' && asset.childConnection);
  return (
    <PortfolioSectionPage
      portfolioId={portfolio.id}
      portfolioName={portfolio.name}
      title="Connections"
      activePath="/portfolios/connections"
      items={connections.map((asset) => ({
        id: asset.id,
        title: asset.childConnection!.application.name,
        description: `Connected to ${asset.childConnection!.account.displayName || 'account'} · ${asset.status}`,
        iconKey: 'access' as const,
      }))}
      emptyTitle="No connections in this portfolio"
      emptyDescription="Connections added to this portfolio will appear here."
    />
  );
}
