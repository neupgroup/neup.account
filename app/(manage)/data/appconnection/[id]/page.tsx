import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { DATA_PRIVACY_PERMISSION_GROUPS } from '@/inapp/permissions/data-permissions';
import ApplicationDetailPage from './page.client';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const pagePermissions = [
  permission('access.connection.view.self', 'for_individual', 'page'),
];

type ApplicationDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

export default async function ApplicationConnectionsDetailDataPage({ params, searchParams }: ApplicationDetailPageProps) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  await requireAnyPermission404(DATA_PRIVACY_PERMISSION_GROUPS.appConnections, accountId);
  return <ApplicationDetailPage params={params} workingProfile={workingProfile || accountId} />;
}
