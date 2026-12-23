import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ApplicationPermissionsPage } from '@/app/(manage)/application/_route-impl/permissions/page';
import { getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { formMetadata } from '@neup/core/metadata';
import { getApplicationDetailsForViewerV2 } from '@/services/applications/manage';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ mode?: string; permission?: string | string[]; workingProfile?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { appid } = await params;
  const { mode } = await searchParams;
  const details = await getApplicationDetailsForViewerV2(appid, { rootMode: mode === 'root' });

  return formMetadata({
    title: details?.name ? `Permissions, ${details.name} Management` : 'Permissions, Application Management',
  });
}

export default async function ApplicationPermissionsCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { mode, permission, workingProfile } = await searchParams;
  const permissionId = getQueryParam(permission);

  if (permissionId) {
    const queryParams = new URLSearchParams();
    if (mode) queryParams.set('mode', mode);
    if (workingProfile) queryParams.set('workingProfile', workingProfile);
    const query = queryParams.size ? `?${queryParams.toString()}` : '';
    redirect(`/application/${encodeURIComponent(appid)}/permissions/${encodeURIComponent(permissionId)}${query}`);
  }

  return ApplicationPermissionsPage({
    applicationId: appid,
    mode,
    workingProfile,
  });
}
