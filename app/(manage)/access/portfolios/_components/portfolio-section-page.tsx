import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { PortfolioSectionNav } from './portfolio-section-nav';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';

export type PortfolioSectionItem = {
  id: string;
  title: string;
  description: string;
  iconKey: 'building' | 'application' | 'access';
  href?: string;
  profileImage?: { src: string; displayName: string };
  status?: string;
};

/** Renders one selected portfolio section and its entries. */
export function PortfolioSectionPage({
  portfolioId,
  portfolioName,
  title,
  activePath,
  showSectionNav = true,
  items,
  emptyTitle,
  emptyDescription,
}: {
  portfolioId: string;
  portfolioName: string;
  title: string;
  activePath: string;
  showSectionNav?: boolean;
  items: PortfolioSectionItem[];
  emptyTitle: string;
  emptyDescription: string;
}) {
  return (
    <main className="grid gap-6">
      <TitleSet
        level={1}
        title={`${portfolioName} · ${title}`}
        subtitle={`View ${title.toLowerCase()} in this portfolio.`}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      {showSectionNav && <PortfolioSectionNav portfolioId={portfolioId} activePath={activePath} />}
      {items.length ? (
        <CardGroup>
          {items.map((item) => (
            <CardGroupItem
              key={item.id}
              leading={item.profileImage ? (
                <LetterDisplayImage
                  src={item.profileImage.src.includes('/_plain_') ? null : item.profileImage.src}
                  displayName={item.profileImage.displayName}
                  alt={item.profileImage.displayName}
                  className="h-11 w-11 shrink-0 rounded-full"
                />
              ) : undefined}
              iconKey={item.profileImage ? undefined : item.iconKey}
              title={item.title}
              href={item.href}
              description={(
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{item.description}</span>
                  {item.status && item.status.toLowerCase() !== 'active' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                      {item.status}
                    </span>
                  )}
                </span>
              )}
            />
          ))}
        </CardGroup>
      ) : (
        <CardGroup>
          <CardGroupItem title={emptyTitle} description={emptyDescription} />
        </CardGroup>
      )}
    </main>
  );
}

/** Shows the portfolio section layout while data loads. */
export function PortfolioSectionPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio section">
      <div className="grid gap-2">
        <div className="h-8 w-72 rounded bg-muted" />
        <div className="h-5 w-80 max-w-full rounded bg-muted/60" />
      </div>
      <div className="h-10 w-96 max-w-full rounded-full bg-muted/60" />
      <CardGroupSkeleton count={3} />
    </main>
  );
}
