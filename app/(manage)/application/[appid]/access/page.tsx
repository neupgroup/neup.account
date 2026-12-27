import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge } from '@neup/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@neup/components/ui/card';
import { AppWindow, UserCircle, UserPlus, Users } from '@/components/icons';
import { formMetadata } from '@neup/core/metadata';
import { getActiveAccountId } from '@/services/account/verify';
import { getApplicationAccessPageData } from '@/services/manage/access/connection-actions';
import { AssignAppAccessForm } from '@/app/(manage)/access/assetConnections/assign-app-access-form';
import { RevokeAppAccessButton } from '@/app/(manage)/access/assetConnections/revoke-app-access-form';

type PageProps = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

/** Builds the application detail link while preserving the acting account context. */
function getApplicationHref(applicationId: string, workingProfile?: string) {
  const query = workingProfile ? `?workingProfile=${encodeURIComponent(workingProfile)}` : '';
  return `/application/${encodeURIComponent(applicationId)}${query}`;
}

/** Loads the current account's grants for one application and provides grant management. */
export default async function ApplicationAccessPage({ params, searchParams }: PageProps) {
  const [{ appid }, { workingProfile }] = await Promise.all([params, searchParams]);
  const accountId = await getActiveAccountId();
  if (!accountId) notFound();

  const applications = await getApplicationAccessPageData({ accountId });
  const application = applications.find((item) => item.id === appid);
  if (!application) notFound();

  return (
    <div className="grid gap-6">
      <Link
        href={getApplicationHref(appid, workingProfile)}
        className="inline-flex w-fit rounded-md text-sm text-muted-foreground hover:text-foreground hover:underline"
      >
        &lt; Back to application
      </Link>

      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40">
          <AppWindow className="h-5 w-5 text-muted-foreground" />
        </span>
        <div>
          <h1 className="font-bold tracking-tight text-2xl leading-8">Access &amp; Sharing</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            Give other accounts access to {application.name} and manage their roles.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg leading-7">{application.name}</CardTitle>
          {application.description ? <p className="text-sm text-muted-foreground">{application.description}</p> : null}
        </CardHeader>
        <CardContent className="space-y-5">
          <section>
            <div className="mb-2 flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Accounts with access</h2>
              <Badge variant="secondary">{application.grantees.length}</Badge>
            </div>
            {application.grantees.length ? (
              <div className="divide-y rounded-lg border">
                {application.grantees.map((grantee) => (
                  <div key={grantee.accountId} className="flex items-center gap-3 p-3">
                    <UserCircle className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{grantee.displayName}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {grantee.roles.map((role) => <Badge key={role} variant="outline">{role}</Badge>)}
                      </div>
                    </div>
                    <RevokeAppAccessButton appId={application.id} memberId={grantee.accountId} displayName={grantee.displayName} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border p-4 text-sm text-muted-foreground">
                <UserPlus className="h-4 w-4" /> No other accounts have direct access yet.
              </div>
            )}
          </section>

          <section className="border-t pt-4">
            <h2 className="mb-2 text-sm font-semibold">Give another account access</h2>
            <AssignAppAccessForm appId={application.id} appName={application.name} availableRoles={application.availableRoles} />
          </section>
        </CardContent>
      </Card>
    </div>
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { appid } = await params;
  const accountId = await getActiveAccountId();
  if (!accountId) return formMetadata({ title: 'Application Access' });
  const application = (await getApplicationAccessPageData({ accountId })).find((item) => item.id === appid);
  return formMetadata({ title: application ? `Access & Sharing, ${application.name}` : 'Application Access' });
}
