import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioSectionPage } from '../_components/portfolio-section-page';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Applications' });

/** Lists application assets from the selected or primary portfolio. */
export default async function PortfolioApplicationsPage({ searchParams }: { searchParams: Promise<{ portfolio?: string }> }) {
  const [{ portfolio: requestedId }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getSelectedAccountPortfolio(accountId, requestedId);
  if (!portfolio) notFound();

  const applications = portfolio.assets.filter((asset) => asset.type === 'application' && asset.childApplication);
  return (
    <PortfolioSectionPage
      portfolioId={portfolio.id}
      portfolioName={portfolio.name}
      title="Applications"
      activePath="/portfolios/applications"
      showSectionNav={false}
      items={applications.map((asset) => ({
        id: asset.id,
        title: asset.childApplication!.name,
        description: asset.childApplication!.description || `Application · ${asset.status}`,
        iconKey: 'application' as const,
      }))}
      emptyTitle="No applications in this portfolio"
      emptyDescription="Applications added to this portfolio will appear here."
    />
  );
}
