import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioEditForm } from './portfolio-edit-form';
import { PortfolioBackLink } from '../../_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Edit Portfolio Details' });

/** Shows editable basic details for an active portfolio owner. */
export default async function EditPortfolioPage({ params }: { params: Promise<{ portfolioid: string }> }) {
  const [{ portfolioid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio || (portfolio.accountId !== accountId && !portfolio.members.some((member) => member.childAccount.id === accountId && member.role === 'owner' && member.status === 'active'))) notFound();

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}`} />
      <TitleSet level={1} title="Edit portfolio details" subtitle="Update the name shown for this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <PortfolioEditForm portfolioId={portfolio.id} initialName={portfolio.name} />
    </main>
  );
}

/** Shows the edit form structure while portfolio details load. */
export function EditPortfolioPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio details"><div className="h-5 w-24 rounded bg-muted" /><div className="grid gap-2"><div className="h-8 w-64 rounded bg-muted" /><div className="h-5 w-80 rounded bg-muted/60" /></div><div className="h-48 rounded-2xl bg-muted/60" /></main>;
}
