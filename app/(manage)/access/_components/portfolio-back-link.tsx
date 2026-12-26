import Link from 'next/link';

/** Renders a portfolio back link and lets Next apply the configured base path. */
export function PortfolioBackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="pl-0 text-muted-foreground hover:bg-transparent hover:text-foreground hover:underline"
    >
      &lt; Go back
    </Link>
  );
}
