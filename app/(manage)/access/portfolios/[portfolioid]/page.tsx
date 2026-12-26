import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioBackLink } from '../_components/portfolio-back-link';

type PageProps = { params: Promise<{ portfolioid: string }> };

/** Defines metadata for a portfolio detail page. */
export async function generateMetadata(): Promise<Metadata> {
  return formMetadata({ title: 'Portfolio Details' });
}

/** Shows portfolio management sections to an active portfolio member. */
export default async function PortfolioDetailPage({ params }: PageProps) {
  const [{ portfolioid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const portfolioPath = `/access/portfolios/${encodeURIComponent(portfolio.id)}`;
  const accountCount = portfolio.assets.filter((asset) => asset.type === 'account').length;

  return (
    <main className="grid gap-8">
      <PortfolioBackLink href="/access/portfolios" />
      <TitleSet
        level={1}
        title={portfolio.name}
        subtitle={`Manage the access and control of Portfolio ${portfolio.name}.`}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Basics"
          subtitle="Portfolio details and settings."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            iconKey="access"
            title="Edit details"
            description="Change the portfolio name and basic details."
            href={`${portfolioPath}/edit`}
          />
          <CardGroupItem
            href={`${portfolioPath}/security`}
            iconKey="verification"
            title="Security"
            description="Review security settings for this portfolio."
          />
          <CardGroupItem
            href={`${portfolioPath}/payments`}
            iconKey="payment"
            title="Payments"
            description="Review payment settings for this portfolio."
          />
        </CardGroup>
      </section>

      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Assets"
          subtitle={`${portfolio.assets.length} ${portfolio.assets.length === 1 ? 'asset' : 'assets'} in this portfolio.`}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            href={`${portfolioPath}/accounts`}
            iconKey="building"
            title="Accounts"
            description={`${accountCount} accounts in this portfolio.`}
          />
          <CardGroupItem
            href={`${portfolioPath}/connections`}
            iconKey="access"
            title="Connections"
            description={`${portfolio.assets.filter((asset) => asset.type === 'connection').length} connections in this portfolio.`}
          />
          <CardGroupItem
            href={`/access/portfolio/${encodeURIComponent(portfolio.id)}/applications`}
            iconKey="application"
            title="Application"
            description={`${portfolio.assets.filter((asset) => asset.type === 'application').length} applications in this portfolio.`}
          />
        </CardGroup>
      </section>

      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Team Access"
          subtitle={`${portfolio.members.length} ${portfolio.members.length === 1 ? 'member' : 'members'} in this portfolio.`}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          <CardGroupItem
            href={`${portfolioPath}/members`}
            iconKey="access"
            title="Members"
            description="View and manage portfolio members."
          />
        </CardGroup>
      </section>
    </main>
  );
}

/** Shows the portfolio detail page layout while its assets and members are loading. */
export function PortfolioDetailPageSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading portfolio">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-5 w-56 rounded bg-muted/60" />
      </div>
      <section className="grid gap-2">
        <div className="h-7 w-32 rounded bg-muted" />
        <CardGroupSkeleton count={3} />
      </section>
      <section className="grid gap-2">
        <div className="h-7 w-32 rounded bg-muted" />
        <CardGroupSkeleton count={2} />
      </section>
    </main>
  );
}
