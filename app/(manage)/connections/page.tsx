import ApplicationsPage from './page.client';
import { notFound } from 'next/navigation';
import { getPersonalAccountId } from '@/services/account/verify';
import { getConnectionsViewContext } from '@/services/applications/connections-view';
import { logActivity } from '@/services/activity/log';

export default async function ApplicationConnectionsDataPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const actorAccountId = await getPersonalAccountId();
  if (!actorAccountId) notFound();
  const context = await getConnectionsViewContext(actorAccountId, workingProfile);
  if (!context) notFound();
  await logActivity(context.selectedAccountId, 'connections.view', 'Success', undefined, actorAccountId);
  return <ApplicationsPage workingProfile={context.selectedAccountId} accountId={context.selectedAccountId} />;
}
