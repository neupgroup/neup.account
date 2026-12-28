import { SharedPermissionNotice } from '@/app/(manage)/application/_components/shared-permission-notice';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  canCurrentAccountManageApplicationRoles,
  canCurrentAccountViewApplicationRoles,
  getApplicationDetailsForViewerV2,
} from '@/services/applications/manage';
import { PermissionSourceForm } from '@/app/(manage)/application/_components/permission-source-form';
import { getAppPermissions, getAppPermissionSourceSettings } from '@/services/applications/authz-manage';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { ShieldAlert } from 'lucide-react';
import { PermissionPanel } from '@/app/(manage)/application/_components/permission-panel';
import { applicationHref, getQueryParam } from '@/app/(manage)/application/_lib/query-param';
import { formMetadata } from '@neup/core/metadata';
import { PermissionDetailEditor } from '@/app/(manage)/application/_components/permission-detail-editor';

/*
::neup.documentation::manage-application-permissions-page
::title Application Permissions Page

Renders the application permission list and detail editor.

::public

This page loads the target application, checks permission-management access, and renders either the permission list or a selected permission detail editor.

::public end

::end
*/

type Props = {
  searchParams: Promise<{ application?: string | string[]; permission?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const resolvedSearchParams = await searchParams;
  const applicationId = getQueryParam(resolvedSearchParams.application);
  const permissionId = getQueryParam(resolvedSearchParams.permission);

  if (!applicationId) {
    return formMetadata({ title: 'Permissions, Application Management' });
  }

  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!permissionId) {
    return formMetadata({
      title: details?.name ? `Permissions, ${details.name} Management` : 'Permissions, Application Management',
    });
  }

  const permissions = await getAppPermissions(applicationId);
  const permission = permissions.find((item) => item.id === permissionId);
  return formMetadata({
    title: [
      permission?.name ?? 'Permission',
      'Permissions',
      details?.name ? `${details.name} Management` : 'Application Management',
    ].join(', '),
  });
}

export default async function ApplicationPermissionsQueryPage({ searchParams }: Props) {
  const resolvedSearchParams = await searchParams;
  const applicationId = getQueryParam(resolvedSearchParams.application);
  const permissionId = getQueryParam(resolvedSearchParams.permission);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationPermissionsPage({
  applicationId,
  permissionId,
  workingProfile,
}: {
  applicationId: string;
  permissionId?: string;
  workingProfile?: string;
}) {
  const routeContext = workingProfile ? { workingProfile } : {};
  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!details) notFound();

  const [canViewPermissions, canManagePermissions] = await Promise.all([
    canCurrentAccountViewApplicationRoles(applicationId),
    canCurrentAccountManageApplicationRoles(applicationId),
  ]);

  if (!canViewPermissions) {
    return (
      <div className="grid gap-8">
        <div className="space-y-4">
          <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
          <TitleSet level={1}
            title="Permissions"
            subtitle={`Manage permissions for ${details.name}.`}
            titleClassName="text-2xl leading-8"
            subtitleClassName="text-sm leading-6"
          />
        </div>
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Access Denied</AlertTitle>
          <AlertDescription>You do not have permission to view application permissions.</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (details.usePermissionFrom) {
    return <SharedPermissionNotice appId={applicationId} sourceId={details.usePermissionFrom} />;
  }

  const permissions = await getAppPermissions(applicationId);
  const source = await getAppPermissionSourceSettings(applicationId);

  if (permissionId) {
    const permission = permissions.find((item) => item.id === permissionId);
    if (!permission) notFound();

    return (
      <div className="grid gap-8">
        <div className="space-y-4">
          <BackButton backsTo={applicationHref('/application/permissions', applicationId, routeContext)} />
          <TitleSet level={1}
            title={permission.name}
            subtitle={permission.description || `Manage permission metadata for ${details.name}.`}
            titleClassName="text-2xl leading-8"
            subtitleClassName="text-sm leading-6"
          />
        </div>

        <PermissionDetailEditor
          appId={applicationId}
          permission={permission}
          canManage={canManagePermissions && !source?.usePermissionFrom}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <BackButton backsTo={applicationHref('/application', applicationId, routeContext)} />
        <TitleSet level={1}
          title="Permissions"
          subtitle={`Define and manage permissions for ${details.name}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      {source && <PermissionSourceForm key={source.usePermissionFrom ?? 'own'} appId={applicationId} sourceId={source.usePermissionFrom} sourceName={source.permissionSource?.name} applications={source.applications} canManage={canManagePermissions} />}

      <PermissionPanel
        appId={applicationId}
        initialPermissions={permissions}
        canManage={canManagePermissions && !source?.usePermissionFrom}
      />
    </div>
  );
}
