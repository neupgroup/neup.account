import { notFound } from 'next/navigation';
import { canCurrentAccountEditApplicationBasics, getApplicationDetailsForViewerV2 } from '@/services/applications/manage';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { ShieldAlert } from 'lucide-react';
import { AppEditForm } from '@/app/(manage)/application/_components/app-edit-form';
import { hasPendingApplicationChange } from '@/services/manage/access/page-data';
import { getActiveAccountId } from '@/services/account/verify';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';

type Props = {
  searchParams: Promise<{ application?: string | string[]; workingProfile?: string }>;
};

export default async function ApplicationEditQueryPage({ searchParams }: Props) {
  const { application, workingProfile } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationEditPage({ applicationId, workingProfile }: { applicationId: string; workingProfile?: string }) {
  const routeContext = workingProfile ? { workingProfile } : {};
  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!details) notFound();

  const canEditBasics = await canCurrentAccountEditApplicationBasics(applicationId);
  if (!canEditBasics) {
    return (
      <div className="grid gap-8">
        <div className="space-y-4">
          <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
          <TitleSet level={1} title="Basic Information" subtitle="Application details." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        </div>
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Access Denied</AlertTitle>
          <AlertDescription>You do not have permission to edit this application.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
        <TitleSet level={1}
          title="Basic Information"
          subtitle={`Update the details for ${details.name}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      <AppEditForm
        appId={applicationId}
        initialName={details.name}
        initialDescription={details.description}
        initialIcon={details.icon}
        initialWebsite={details.website}
        initialStatus={details.status ?? 'development'}
        hasPendingRequest={await (async () => {
          const accountId = await getActiveAccountId(workingProfile);
          return accountId ? hasPendingApplicationChange(accountId) : false;
        })()}
      />
    </div>
  );
}
