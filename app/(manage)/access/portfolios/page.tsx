import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolios } from '@/services/manage/portfolios';

export const metadata: Metadata = formMetadata({ title: 'Portfolios' });

/** Lists the portfolios available to the signed-in account. */
export default async function PortfoliosPage() {
  const accountId = await getPersonalAccountId();
  if (!accountId) notFound();

  const portfolios = await getAccountPortfolios(accountId);

  return (
    <main className="grid gap-8">
      <TitleSet
        level={1}
        title="Portfolios"
        subtitle="View the accounts, applications, and people grouped in each portfolio."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <CardGroup>
        <CardGroupItem
          href="/access/portfolios/new"
          iconKey="access"
          title="Create a portfolio"
          description="Start a portfolio and become its owner."
        />
        {portfolios.length === 0 ? (
          <CardGroupItem
            iconKey="building"
            title="No portfolios yet"
            description="Portfolios you own or have been added to will appear here."
          />
        ) : (
          portfolios.map((portfolio) => (
            <CardGroupItem
              key={portfolio.id}
              href={`/access/portfolios/${encodeURIComponent(portfolio.id)}`}
              iconKey="building"
              title={portfolio.name}
              description={`${portfolio._count.assets} ${portfolio._count.assets === 1 ? 'asset' : 'assets'} · ${portfolio._count.members} ${portfolio._count.members === 1 ? 'member' : 'members'}`}
            />
          ))
        )}
      </CardGroup>
    </main>
  );
}

/** Shows the portfolio list layout while its membership data is loading. */
export function PortfoliosPageSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading portfolios">
      <div className="grid gap-2">
        <div className="h-8 w-48 rounded bg-muted" />
        <div className="h-5 w-96 max-w-full rounded bg-muted/60" />
      </div>
      <CardGroupSkeleton count={3} />
    </main>
  );
}
