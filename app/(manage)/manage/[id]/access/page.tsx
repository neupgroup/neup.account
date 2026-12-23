import { redirect } from 'next/navigation';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

/**
 * ::neup.documentation::managed-account-access-redirect-page
 * ::title Managed Account Access Redirect Page
 *
 * Redirects legacy managed-account access routes to the shared selected-account access interface.
 *
 * ::public
 *
 * `/manage/[id]/access` now forwards to `/access?selectedProfile=[id]` so team, connection, application, family, invitation, and blocked-account navigation can preserve the selected account in the query string.
 *
 * ::public end
 *
 * ::private
 *
 * The destination access page performs the permission checks and returns `notFound()` when the signed-in profile cannot view the selected account access surface.
 *
 * ::private end
 *
 * ::end
 */
export default async function ManagedAccountAccessRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
}) {
  const { id } = await params;
  const { workingProfile } = await searchParams;

  redirect(withWorkingProfile(`/access?selectedProfile=${encodeURIComponent(id)}`, workingProfile));
}
