import { redirect } from 'next/navigation';

type SearchParamValue = string | string[] | undefined;

/** Preserves query parameters when redirecting the plural legacy route. */
function buildLegacyQuery(searchParams: Record<string, SearchParamValue>) {
  const params = new URLSearchParams();
  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Redirects the plural legacy route to the new connections page. */
export default async function LegacyConnectionsPluralPage({ searchParams }: {
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  redirect(`/connections${buildLegacyQuery(await searchParams)}`);
}
