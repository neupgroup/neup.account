import { notFound } from 'next/navigation';
import {
  canCurrentAccountManageApplicationRoles,
  canCurrentAccountUpdateApplicationConfig,
  canCurrentAccountViewApplicationConfig,
  getApplicationDetailsForViewerV2,
  getAppConfigData,
} from '@/services/applications/manage';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { ShieldAlert } from 'lucide-react';
import { AppConfigForm } from '@/app/(manage)/application/_components/app-config-form';
import { PermissionSourceForm } from '@/app/(manage)/application/_components/permission-source-form';
import { getAppPermissionSourceSettings } from '@/services/applications/authz-manage';
import { getQueryParam } from '@/app/(manage)/application/_lib/query-param';

type Props = {
  searchParams: Promise<{ application?: string | string[] }>;
};

export default async function ApplicationConfigQueryPage({ searchParams }: Props) {
  const { application } = await searchParams;
  const applicationId = getQueryParam(application);

  if (applicationId) notFound();
  notFound();
}

export async function ApplicationConfigPage({ applicationId, workingProfile }: { applicationId: string; workingProfile?: string }) {
  const returnParams = new URLSearchParams();
  if (workingProfile) returnParams.set('workingProfile', workingProfile);
  const applicationHrefQuery = returnParams.toString();
  const applicationListHref = applicationHrefQuery ? `/application?${applicationHrefQuery}` : '/application';

  const details = await getApplicationDetailsForViewerV2(applicationId);
  if (!details) notFound();

  const [canViewConfig, canUpdateConfig] = await Promise.all([
    canCurrentAccountViewApplicationConfig(applicationId),
    canCurrentAccountUpdateApplicationConfig(applicationId),
  ]);

  if (!canViewConfig) {
    return (
      <div className="grid gap-8">
        <div className="space-y-4">
          <BackButton backsTo={applicationListHref} />
          <TitleSet level={1} title="Configuration" subtitle="API and access configuration." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        </div>
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Access Denied</AlertTitle>
          <AlertDescription>You do not have permission to view this application configuration.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const [config, permissionSource, canManagePermissions] = await Promise.all([
    getAppConfigData(applicationId),
    getAppPermissionSourceSettings(applicationId),
    canCurrentAccountManageApplicationRoles(applicationId),
  ]);
  if (!config) notFound();

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <BackButton backsTo={applicationListHref} />
        <TitleSet level={1}
          title="Configuration"
          subtitle={`Permission source, API secret, response fields, token fields, SSO origins, and server IPs for ${details.name}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      {permissionSource && (
        <PermissionSourceForm
          key={permissionSource.usePermissionFrom ?? 'own'}
          appId={applicationId}
          sourceId={permissionSource.usePermissionFrom}
          sourceName={permissionSource.permissionSource?.name}
          applications={permissionSource.applications}
          canManage={canManagePermissions}
        />
      )}

      <AppConfigForm
        appId={applicationId}
        canUpdate={canUpdateConfig}
        hasSecretKey={config.hasSecretKey}
        initialAccess={config.access}
        initialTokenFields={config.tokenFields}
        initialParty={config.party}
        initialOrigins={config.silentSsoOrigins}
        initialServerIps={config.serverIps}
        initialAccountUpdateWebhookUrl={config.accountUpdateWebhookUrl}
        initialRoleUpdateWebhookUrl={config.roleUpdateWebhookUrl}
        initialAllowDevMode={config.allowDevMode}
        initialAllowDevIpMode={config.allowDevIpMode}
        initialDefinedScopes={config.definedScopes}
        initialAllowMultipleDefinedScopes={config.allowMultipleDefinedScopes}
        initialApplicableForDefinitions={config.applicableForDefinitions}
      />
    </div>
  );
}
