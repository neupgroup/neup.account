import { forbidden, notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import {
  canCurrentAccountUpdateApplicationUserRole,
  canCurrentAccountViewApplicationUsers,
  getApplicationDetailsForViewerV2,
  getApplicationRoleOptions,
  getApplicationUserConnectionDetails,
} from '@/services/applications/manage';
import { RoleSelector } from '../_components/role-selector';

type Props = {
  params: Promise<{ connId: string }>;
  searchParams: Promise<{ application?: string | string[]; workingProfile?: string }>;
};

export default async function ApplicationUserRolesQueryPage({ params, searchParams }: Props) {
  const { connId } = await params;
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationUserRolesPage({
  applicationId,
  connId,
  workingProfile,
}: {
  applicationId: string;
  connId: string;
  workingProfile?: string;
}) {
  const [applicationDetails, details, canViewUsers, canUpdateUserRole] = await Promise.all([
    getApplicationDetailsForViewerV2(applicationId),
    getApplicationUserConnectionDetails({ appId: applicationId, connectionId: connId }),
    canCurrentAccountViewApplicationUsers(applicationId),
    canCurrentAccountUpdateApplicationUserRole(applicationId),
  ]);

  if (!applicationDetails || !details) notFound();
  if (!canViewUsers) forbidden();
  if (!canUpdateUserRole) forbidden();
  const roles = await getApplicationRoleOptions(applicationId, details.accountType, {
    includeRoleIds: [...details.roleIds, ...details.pendingRoleIds],
  });

  return (
    <div className="grid gap-6">
      <BackButton backsTo={applicationHref(`/application/users/${details.connectionId}`, applicationId, workingProfile ? { workingProfile } : undefined)} />

      <div className="grid gap-0.5">
        <h1 className="font-bold tracking-tight text-2xl leading-8">Role Management</h1>
        <p className="text-muted-foreground text-sm leading-6">{applicationDetails.name}</p>
      </div>

      <RoleSelector
        appId={applicationId}
        connectionId={details.connectionId}
        roles={roles}
        currentRoleIds={details.roleIds}
        pendingRoleIds={details.pendingRoleIds}
      />
    </div>
  );
}
