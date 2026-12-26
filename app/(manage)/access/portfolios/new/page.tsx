import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { PortfolioForm } from './portfolio-form';
import { PortfolioBackLink } from '../../_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Create Portfolio' });

/** Shows the portfolio creation form to a signed-in account. */
export default async function NewPortfolioPage() {
  const accountId = await getPersonalAccountId();
  if (!accountId) notFound();

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href="/access/portfolios" />
      <TitleSet
        level={1}
        title="Create a portfolio"
        subtitle="Group accounts, applications, and connections, then manage who belongs to the portfolio."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <PortfolioForm />
    </main>
  );
}

/** Shows the form structure while the new portfolio page loads. */
export function NewPortfolioPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio creation">
      <div className="h-8 w-28 rounded bg-muted" />
      <div className="grid gap-2">
        <div className="h-8 w-56 rounded bg-muted" />
        <div className="h-5 w-96 max-w-full rounded bg-muted/60" />
      </div>
      <div className="h-52 rounded-2xl bg-muted/60" />
    </main>
  );
}
