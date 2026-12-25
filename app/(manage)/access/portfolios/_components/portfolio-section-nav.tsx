import Link from 'next/link';

const sections = [
  { href: 'accounts', label: 'Accounts' },
  { href: 'application', label: 'Applications' },
  { href: 'connections', label: 'Connections' },
  { href: 'members', label: 'Team' },
] as const;

/** Shows portfolio sections while preserving the selected portfolio. */
export function PortfolioSectionNav({ portfolioId, activePath }: { portfolioId: string; activePath: string }) {
  return (
    <nav aria-label="Portfolio sections" className="flex flex-wrap gap-2">
      {sections.map((section) => {
        const active = activePath === section.href;
        return (
          <Link
            key={section.href}
            href={`/access/portfolios/${encodeURIComponent(portfolioId)}/${section.href}`}
            aria-current={active ? 'page' : undefined}
            className={`rounded-full border px-4 py-2 text-sm transition-colors ${active ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
