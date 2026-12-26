import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { BackButton } from '@neup/components/elements/backButton';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioEditForm } from '../_components/portfolio-edit-form';

export const metadata: Metadata = formMetadata({ title: 'Edit Portfolio Details' });
/** Shows editable details for the selected portfolio. */
export default async function EditPortfolioPage({ searchParams }: { searchParams: Promise<{ portfolio?: string }> }) {
  const [{ portfolio: portfolioId }, accountId] = await Promise.all([searchParams, getPersonalAccountId()]);
  if (!accountId || !portfolioId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioId);
  if (!portfolio || (portfolio.accountId !== accountId && !portfolio.members.some((member) => member.childAccount.id === accountId && member.role === 'owner' && member.status === 'active'))) notFound();
  return <main className="grid gap-6"><BackButton backsTo={`/access?portfolio=${encodeURIComponent(portfolio.id)}`} /><TitleSet level={1} title="Edit portfolio details" subtitle="Update the name shown for this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" /><PortfolioEditForm portfolioId={portfolio.id} initialName={portfolio.name} /></main>;
}
/** Shows the edit form structure while portfolio details load. */
export function EditPortfolioPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-8 w-64 rounded bg-muted" /><div className="h-48 rounded-2xl bg-muted/60" /></main>; }
