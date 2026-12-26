import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { BackButton } from '@neup/components/elements/backButton';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
export const metadata: Metadata = formMetadata({ title: 'Portfolio Payments' });
/** Shows the payment overview for the selected portfolio. */
export default async function PortfolioPaymentsPage({ searchParams }: { searchParams: Promise<{ portfolio?: string }> }) {
  const [{ portfolio: id }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!id || !accountId) notFound();
  const portfolio = await getAccountPortfolio(accountId, id);
  if (!portfolio) notFound();
  return <main className="grid gap-6"><BackButton backsTo={`/access?portfolio=${encodeURIComponent(portfolio.id)}`} /><TitleSet level={1} title={`${portfolio.name} · Payments`} subtitle="Payment settings for this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /><CardGroup><CardGroupItem iconKey="payment" title="Portfolio payments" description="There are no portfolio-specific payment settings available yet." /></CardGroup></main>;
}
/** Shows the payments page layout while portfolio data loads. */
export function PortfolioPaymentsPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-8 w-72 rounded bg-muted" /><div className="h-20 rounded-2xl bg-muted/60" /></main>; }
