import { redirect } from 'next/navigation';

/** Redirects legacy singular portfolio subroutes to the shared portfolio context. */
export default async function LegacyPortfolioApplicationLayout({ children, params }: { children: React.ReactNode; params: Promise<{ portfolioid: string }> }) {
  const { portfolioid } = await params;
  redirect(`/access?portfolio=${encodeURIComponent(portfolioid)}`);
}
