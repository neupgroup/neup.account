import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { DATA_PRIVACY_PERMISSION_GROUPS } from '@/inapp/permissions/data-permissions';
import ApplicationsPage from './page.client';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const pagePermissions = [
  permission('access.connection.view.self', 'for_individual', 'page'),
];

export default async function ApplicationConnectionsDataPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  await requireAnyPermission404(DATA_PRIVACY_PERMISSION_GROUPS.appConnections, accountId);
  return <ApplicationsPage workingProfile={workingProfile || accountId} />;
}
