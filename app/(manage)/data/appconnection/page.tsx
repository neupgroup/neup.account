import { redirect } from 'next/navigation';

type SearchParamValue = string | string[] | undefined;

/** Builds a query string without dropping repeated legacy-route parameters. */
function buildLegacyQuery(searchParams: Record<string, SearchParamValue>) {
  const params = new URLSearchParams();
  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Redirects the retired data route to the connections page. */
export default async function LegacyConnectionsPage({ searchParams }: {
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  redirect(`/connections${buildLegacyQuery(await searchParams)}`);
}
