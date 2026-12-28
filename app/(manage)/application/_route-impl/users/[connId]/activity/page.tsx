import { forbidden, notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { Card, CardContent, CardHeader, CardTitle } from '@neup/components/ui/card';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { canCurrentAccountViewApplicationUsers } from '@/services/applications/manage';

type Props = {
  params: Promise<{ connId: string }>;
  searchParams: Promise<{ application?: string | string[]; workingProfile?: string }>;
};

export default async function ApplicationUserActivityQueryPage({ params, searchParams }: Props) {
  const { connId } = await params;
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationUserActivityPage({ applicationId, connId, workingProfile }: { applicationId: string; connId: string; workingProfile?: string }) {
  const canViewUsers = await canCurrentAccountViewApplicationUsers(applicationId);
  if (!canViewUsers) forbidden();

  return (
    <div className="grid gap-6">
      <BackButton backsTo={applicationHref(`/application/users/${connId}`, applicationId, workingProfile ? { workingProfile } : undefined)} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg leading-7">Activity</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          User activity timeline for this application connection will be added here.
        </CardContent>
      </Card>
    </div>
  );
}
