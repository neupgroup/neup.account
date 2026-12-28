import type { Metadata } from 'next';
import { forbidden, notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import {
  canCurrentAccountViewApplicationUsers,
  getApplicationDetailsForViewerV2,
  getApplicationUserStats,
} from '@/services/applications/manage';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { UsersList } from './_components/users-list';
import { formMetadata } from '@neup/core/metadata';
import { FlowLink } from '@/components/flow-link';

type Props = {
  searchParams: Promise<{ application?: string | string[]; role?: string | string[]; workingProfile?: string }>;
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (!applicationId) {
    return formMetadata({ title: 'Users, Application Management' });
  }

  const details = await getApplicationDetailsForViewerV2(applicationId);
  return formMetadata({
    title: details?.name ? `Users, ${details.name} Management` : 'Users, Application Management',
  });
}

export default async function ApplicationUsersQueryPage({ searchParams }: Props) {
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationUsersPage({
  applicationId,
  role,
  workingProfile,
}: {
  applicationId: string;
  role?: string;
  workingProfile?: string;
}) {
  const routeContext = workingProfile ? { workingProfile } : {};
  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!details) notFound();
  const canViewUsers = await canCurrentAccountViewApplicationUsers(applicationId);
  if (!canViewUsers) forbidden();
  const userStats = await getApplicationUserStats(applicationId);
  const userCount = userStats?.total ?? 0;

  return (
    <div className="grid gap-6">
      <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />

      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">
          Users{' '}
          <span className="text-muted-foreground">
            of{' '}
            <FlowLink
              href={applicationHref('/application', applicationId, routeContext)}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {details.name}
            </FlowLink>
          </span>
        </h1>
        <p className="text-muted-foreground text-sm leading-6">
          {role
            ? 'Showing users assigned to the selected role.'
            : `${userCount.toLocaleString()} user${userCount === 1 ? '' : 's'} found for the application.`}
        </p>
      </div>

      <UsersList appId={applicationId} roleId={role} workingProfile={workingProfile} />
    </div>
  );
}
