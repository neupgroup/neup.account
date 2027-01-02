import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getApplicationsManagePageData } from '@/services/applications/application-page-data';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { AlertTriangle } from '@/components/icons';
import { Suspense } from 'react';
import { ApplicationsPillView } from '@/app/(manage)/application/_components/applications-pill-view';
import { getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { formMetadata } from '@neup/core/metadata';
import { CardGroupSkeleton } from '@/components/ui/card-group';

/*
::neup.documentation::application-manage-page

Server entry for the `/application` route.

The application list suspense fallback renders a stable skeleton while the
development applications load.

::end
*/

type Props = {
  searchParams: Promise<{ application?: string | string[]; workingProfile?: string }>;
};

function ApplicationsPillViewSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Loading applications">
      <CardGroupSkeleton count={3} />
    </div>
  );
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  await searchParams;
  return formMetadata({ title: 'Application Management' });
}

export default async function ApplicationsManagePage({ searchParams }: Props) {
  const resolvedSearchParams = await searchParams;
  const applicationId = getQueryParam(resolvedSearchParams.application);
  const workingProfile = resolvedSearchParams.workingProfile?.trim() || undefined;

  if (applicationId) notFound();

  const pageData = await getApplicationsManagePageData();
  if (!pageData) notFound();

  const { sections, canCreateApplication, hasPartialError } = pageData;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">Applications</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Manage and administer applications.
        </p>
      </div>

      {hasPartialError && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Partial load</AlertTitle>
          <AlertDescription>
            Some application data could not be loaded. The sections below may be incomplete.
          </AlertDescription>
        </Alert>
      )}

      {sections.length === 0 ? (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">
            No applications available. You need developer or administrator access to see applications here.
          </div>
        </div>
      ) : (
        <Suspense fallback={<ApplicationsPillViewSkeleton />}>
          <ApplicationsPillView
            sections={sections}
            canCreateApplication={canCreateApplication}
            workingProfile={workingProfile}
          />
        </Suspense>
      )}
    </div>
  );
}
