import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioBackLink } from '../../_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Security' });

/** Shows the security overview for an active portfolio member. */
export default async function PortfolioSecurityPage({ params }: { params: Promise<{ portfolioid: string }> }) {
  const [{ portfolioid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}`} />
      <TitleSet level={1} title={`${portfolio.name} · Security`} subtitle="Security settings for this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <CardGroup>
        <CardGroupItem iconKey="verification" title="Portfolio access" description="Manage who can access this portfolio from the Team section." href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members`} />
      </CardGroup>
    </main>
  );
}

/** Shows the security page layout while portfolio data loads. */
export function PortfolioSecurityPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio security"><div className="h-5 w-24 rounded bg-muted" /><div className="grid gap-2"><div className="h-8 w-72 rounded bg-muted" /><div className="h-5 w-80 rounded bg-muted/60" /></div><div className="h-20 rounded-2xl bg-muted/60" /></main>;
}
