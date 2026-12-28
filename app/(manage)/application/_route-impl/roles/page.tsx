import { SharedPermissionNotice } from '@/app/(manage)/application/_components/shared-permission-notice';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  canCurrentAccountManageApplicationRoles,
  canCurrentAccountResetApplicationRolePush,
  canCurrentAccountViewApplicationRoles,
  getApplicationDetailsForViewerV2,
} from '@/services/applications/manage';
import { getAppDefaultRoleId, getAppRoles } from '@/services/applications/authz-manage';
import { getAuthzWebhookUrl } from '@/services/applications/authz-webhook';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { ShieldAlert } from 'lucide-react';
import { RolesPanel } from '@/app/(manage)/application/_components/roles-panel';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { formMetadata } from '@neup/core/metadata';

type Props = {
  searchParams: Promise<{ application?: string | string[]; workingProfile?: string }>;
};

/**
 * ::neup.documentation::manage-application-roles-page
 * ::title Application Roles Page
 *
 * Server page for viewing and managing one application's roles and permissions.
 *
 * ::public
 *
 * This page resolves the target application, checks role-view access, and renders the roles panel with current role data.
 *
 * ::public end
 *
 * ::private
 *
 * Role-management, push-reset permissions, and default-role data are all loaded server-side so the panel can render in one pass.
 *
 * ::private end
 *
 * ::end
 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { application, workingProfile } = await searchParams;
  const applicationId = getQueryParam(application);

  if (!applicationId) {
    return formMetadata({ title: 'Roles & Permissions, Application Management' });
  }

  const details = await getApplicationDetailsForViewerV2(applicationId);
  return formMetadata({
    title: details?.name
      ? `Roles & Permissions, ${details.name} Management`
      : 'Roles & Permissions, Application Management',
  });
}

export default async function ApplicationRolesQueryPage({ searchParams }: Props) {
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationRolesPage({ applicationId, workingProfile }: { applicationId: string; workingProfile?: string }) {
  const routeContext = workingProfile ? { workingProfile } : {};
  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!details) notFound();

  const [canViewRoles, canManageRoles, canResetPush] = await Promise.all([
    canCurrentAccountViewApplicationRoles(applicationId),
    canCurrentAccountManageApplicationRoles(applicationId),
    canCurrentAccountResetApplicationRolePush(applicationId),
  ]);
  if (!canViewRoles) {
    return (
      <div className="grid gap-8">
        <div className="space-y-4">
          <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
          <TitleSet level={1}
            title="Roles & Permissions"
            subtitle={`Manage permissions and roles for ${details.name}.`}
            titleClassName="text-2xl leading-8"
            subtitleClassName="text-sm leading-6"
          />
        </div>
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Access Denied</AlertTitle>
          <AlertDescription>You do not have permission to view application roles.</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (details.usePermissionFrom) {
    return <SharedPermissionNotice appId={applicationId} sourceId={details.usePermissionFrom} />;
  }

  const [roles, webhookUrl, defaultRoleId] = await Promise.all([
    getAppRoles(applicationId),
    getAuthzWebhookUrl(applicationId),
    getAppDefaultRoleId(applicationId),
  ]);

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
        <TitleSet level={1}
          title="Roles & Permissions"
          subtitle={`Manage roles for ${details.name}. Open a role to assign permissions.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      <RolesPanel
        appId={applicationId}
        canManage={canManageRoles}
        canResetPush={canResetPush}
        initialRoles={roles}
        hasWebhook={Boolean(webhookUrl)}
        defaultRoleId={defaultRoleId}
      />
    </div>
  );
}
