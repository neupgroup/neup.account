import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { AddMemberForm } from '../../_components/add-member-form';

export const metadata: Metadata = formMetadata({ title: 'Add Portfolio Member' });

type PageProps = { searchParams: Promise<{ portfolio?: string }> };

/** Shows the member lookup flow for a portfolio selected through the access route. */
export default async function AddPortfolioMemberPage({ searchParams }: PageProps) {
  const [{ portfolio: portfolioId }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!accountId || !portfolioId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioId);
  if (!portfolio) notFound();

  return (
    <main className="grid gap-6">
      <BackButton backsTo={`/access/team?portfolio=${encodeURIComponent(portfolio.id)}`} />
      <TitleSet level={1} title="Add another member" subtitle={`Find someone to add to ${portfolio.name}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <AddMemberForm parentPortfolioId={portfolio.id} />
    </main>
  );
}

/** Shows the add-member page loading state. */
export function AddPortfolioMemberPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading add member"><div className="h-5 w-24 rounded bg-muted" /><div className="grid gap-2"><div className="h-8 w-64 rounded bg-muted" /><div className="h-5 w-72 rounded bg-muted/60" /></div><div className="h-12 rounded-lg bg-muted/60" /></main>;
}
