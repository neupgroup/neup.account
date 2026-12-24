import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { AppWindow, BarChart, Building, ChevronRight, Share2, type LucideIcon } from '@/components/icons';
import { getPersonalAccountId } from '@/services/account/verify';
import { getPortfolioApplications } from '@/services/manage/access/portfolio-applications';

const applicationIconMap: Record<string, LucideIcon> = {
  'app-window': AppWindow,
  building: Building,
  'bar-chart': BarChart,
  'share-2': Share2,
};

/** Renders an application card using its configured icon when available. */
function PortfolioApplicationCard({ application }: {
  application: { id: string; name: string; description: string | null; icon: string | null };
}) {
  const Icon = application.icon ? applicationIconMap[application.icon] ?? AppWindow : AppWindow;

  return (
    <CardGroupItem
      href={`/application/${encodeURIComponent(application.id)}`}
      className="group justify-between"
    >
      <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted/60">
            <Icon className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-medium leading-6">{application.name}</p>
            <p className="truncate text-sm text-muted-foreground">{application.description || application.id}</p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
    </CardGroupItem>
  );
}

/** Defines the route metadata for portfolio applications. */
export async function generateMetadata(): Promise<Metadata> {
  return formMetadata({ title: 'Portfolio Applications' });
}

/** Displays the applications available in the signed-in account's portfolios. */
export default async function PortfolioApplicationsPage() {
  const accountId = await getPersonalAccountId();
  if (!accountId) notFound();

  const portfolios = await getPortfolioApplications(accountId);
  const applicationCount = portfolios.reduce((count, portfolio) => count + portfolio.applications.length, 0);

  return (
    <main className="grid gap-8">
      <TitleSet
        level={1}
        title="Portfolio Applications"
        subtitle="Applications you own or can access through your portfolios."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      {applicationCount === 0 ? (
        <CardGroup>
          <CardGroupItem
            iconKey="application"
            title="No portfolio applications yet"
            description="Applications owned by your portfolios or shared with their active members will appear here."
          />
        </CardGroup>
      ) : portfolios.filter((portfolio) => portfolio.applications.length > 0).map((portfolio) => (
        <section className="grid gap-2" key={portfolio.portfolioId}>
          <TitleSet
            level={2}
            title={portfolio.portfolioName}
            subtitle={`${portfolio.applications.length} ${portfolio.applications.length === 1 ? 'application' : 'applications'}`}
            titleClassName="text-lg leading-7"
            subtitleClassName="text-sm leading-6"
          />
          <CardGroup>
            {portfolio.applications.map((application) => (
              <PortfolioApplicationCard key={application.id} application={application} />
            ))}
          </CardGroup>
        </section>
      ))}
    </main>
  );
}

/** Provides the portfolio and application card shape while the page is loading. */
export function PortfolioApplicationsSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading portfolio applications">
      <div className="grid gap-2">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-5 w-96 max-w-full rounded bg-muted/60" />
      </div>
      <CardGroupSkeleton count={3} />
    </main>
  );
}
