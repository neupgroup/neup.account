/** Preserve the active working profile when building a local management URL. */
export function withWorkingProfile(href: string, workingProfile?: string | null): string {
  const normalizedProfile = workingProfile?.trim();
  if (!normalizedProfile) return href;
  const [pathname, query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  params.set('workingProfile', normalizedProfile);
  return `${pathname}?${params.toString()}`;
}
