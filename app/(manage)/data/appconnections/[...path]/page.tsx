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

/** Redirects nested plural legacy route paths to the new connections subtree. */
export default async function LegacyConnectionsPluralSubpage({ params, searchParams }: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  const [{ path }, queryParams] = await Promise.all([params, searchParams]);
  const nextPath = path.map((segment) => encodeURIComponent(segment)).join('/');
  redirect(`/connections/${nextPath}${buildLegacyQuery(queryParams)}`);
}
