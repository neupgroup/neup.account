import ApplicationDetailPage from './page.client';
import { notFound } from 'next/navigation';
import { getPersonalAccountId } from '@/services/account/verify';
import { getConnectionsViewContext } from '@/services/applications/connections-view';
import { logActivity } from '@/services/activity/log';

type ApplicationDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

export default async function ApplicationConnectionsDetailDataPage({ params, searchParams }: ApplicationDetailPageProps) {
  const { workingProfile } = await searchParams;
  const actorAccountId = await getPersonalAccountId();
  if (!actorAccountId) notFound();
  const context = await getConnectionsViewContext(actorAccountId, workingProfile);
  if (!context) notFound();
  await logActivity(context.selectedAccountId, 'connections.view', 'Success', undefined, actorAccountId);
  return <ApplicationDetailPage params={params} workingProfile={context.selectedAccountId} accountId={context.selectedAccountId} />;
}
