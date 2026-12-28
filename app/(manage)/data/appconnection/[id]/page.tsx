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

/** Redirects a legacy application detail URL to its new connections URL. */
export default async function LegacyConnectionDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  redirect(`/connections/${encodeURIComponent(id)}${buildLegacyQuery(queryParams)}`);
}
