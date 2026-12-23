/*
::neup.documentation::application-detail-page

Server-rendered application detail page for the `/application` route.

Back-navigation and management links preserve `mode=root` so direct root-mode
entry stays in the same server-rendered context.

::end
*/

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Badge } from '@neup/components/ui/badge';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { ApplicationDangerZone } from '@/app/(manage)/application/_components/application-danger-zone';
import {
  getApplicationDetailPageData,
} from '@/services/applications/manage';
import { deleteManagedApplicationFromDetailsPage } from '@/services/applications/form-actions';
import { AppWindow, Building, BarChart, Share2, ExternalLink, Users, UserPlus, type LucideIcon } from '@/components/icons';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';

function iconFor(appIcon?: string): LucideIcon {
  const appIconMap: Record<string, LucideIcon> = {
    'app-window': AppWindow,
    building: Building,
    'bar-chart': BarChart,
    'share-2': Share2,
  };
  return appIcon ? (appIconMap[appIcon] || AppWindow) : AppWindow;
}

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  active: 'default',
  development: 'secondary',
  rejected: 'destructive',
  blocked: 'destructive',
};

type Props = {
  applicationId: string;
  mode?: string;
  workingProfile?: string;
};

// Map application destinations to serializable keys supported by CardGroupItem.
function getManagementCardIcon(key: string): 'configuration' | 'application' | 'roles' | 'requests' | 'access' | 'logs' | 'developmentLogs' {
  if (key === 'basics') return 'application';
  if (key === 'config') return 'configuration';
  if (key === 'roles' || key === 'permissions') return 'roles';
  if (key === 'requests') return 'requests';
  if (key === 'access') return 'access';
  if (key === 'logs') return 'logs';
  return 'developmentLogs';
}

export async function ApplicationDetailPage({ applicationId, mode, workingProfile }: Props) {
  const queryContext = { ...(mode ? { mode } : {}), ...(workingProfile ? { workingProfile } : {}) };
  const listParams = new URLSearchParams(queryContext);
  const applicationListHref = listParams.size ? `/application?${listParams.toString()}` : '/application';
  const pageData = await getApplicationDetailPageData(applicationId, { rootMode: mode === 'root' });
  if (!pageData) notFound();
  const { details, userStats, logPermissions, permissions } = pageData;

  const Icon = iconFor(details.icon);
  const deleteAction = deleteManagedApplicationFromDetailsPage.bind(
    null,
    applicationId,
    applicationListHref,
  );

  const managementCards = [
    permissions.canEditBasics
      ? {
          key: 'basics',
          href: applicationHref('/application/edit', applicationId, queryContext),
          title: 'Basic Information',
          description: 'Update name, description, icon, website, and status.',
        }
      : null,
    permissions.canViewConfig
      ? {
          key: 'config',
          href: applicationHref('/application/config', applicationId, queryContext),
          title: 'Configuration',
          description: 'API secret, response fields, and silent SSO origins.',
        }
      : null,
    permissions.canViewRoles && !details.usePermissionFrom
      ? {
          key: 'roles',
          href: applicationHref('/application/roles', applicationId, queryContext),
          title: 'Roles & Permissions',
          description: 'Define permissions and group them into roles for access grants.',
        }
      : null,
    permissions.canViewRoles && !details.usePermissionFrom
      ? {
          key: 'permissions',
          href: applicationHref('/application/permissions', applicationId, queryContext),
          title: 'Permissions',
          description: 'Create and manage permission definitions for this application.',
        }
      : null,
    permissions.canViewRoles
      ? {
          key: 'requests',
          href: applicationHref('/application/requests', applicationId, queryContext),
          title: 'Requests',
          description: 'Review role assignment requests waiting for approval.',
        }
      : null,
    permissions.canViewApplicationAccess
      ? {
          key: 'access',
          href: applicationHref('/application/access', applicationId, queryContext),
          title: 'Access & Sharing',
          description: 'Grant this application to other accounts and manage their roles.',
        }
      : null,
    logPermissions.canViewLogs
        ? {
          key: 'logs',
          href: `/data/activity?application=${encodeURIComponent(applicationId)}${workingProfile ? `&workingProfile=${encodeURIComponent(workingProfile)}` : ''}`,
          title: 'Application Logs',
          description: 'View activity and change history for this application.',
        }
      : null,
    logPermissions.canViewDevLogs
        ? {
          key: 'dev-logs',
          href: applicationHref('/application/logs', applicationId, queryContext),
          title: 'Development API Logs',
          description: 'Inspect request and response logs captured while app status is development.',
        }
      : null,
  ].filter((card): card is { key: string; href: string; title: string; description: string } => card !== null);

  return (
    <div className="grid gap-6">
      <Link
        href={applicationListHref}
        className="inline-flex w-fit items-center rounded-md pl-0 text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground hover:underline"
      >
        &lt; Go back
      </Link>

      <div className="flex items-start gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border bg-muted/40 shrink-0">
            <Icon className="h-5 w-5 text-muted-foreground" />
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-bold tracking-tight text-2xl leading-8">{details.name}</h1>
              {details.status && (
                <Badge variant={statusVariant[details.status] ?? 'outline'} className="capitalize">
                  {details.status}
                </Badge>
              )}
              {details.isInternal && (
                <Badge variant="outline">Internal</Badge>
              )}
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{details.description || 'No description available.'}</p>
            {details.website && (
              <a
                href={details.website}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary hover:underline inline-flex items-center gap-1 mt-0.5"
              >
                {details.website}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {permissions.canViewUsers ? (
        <CardGroup className="md:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Users', value: userStats?.total ?? 0, description: 'All connected accounts', icon: Users },
              { label: 'Last 24 Hours', value: userStats?.last24h ?? 0, description: 'New connections today', icon: UserPlus, activeSince: '1d' },
              { label: 'Last 7 Days', value: userStats?.lastWeek ?? 0, description: 'New connections this week', icon: UserPlus, activeSince: '7d' },
              { label: 'Last 30 Days', value: userStats?.lastMonth ?? 0, description: 'New connections this month', icon: UserPlus, activeSince: '30d' },
            ].map(({ label, value, description, icon: StatIcon, activeSince }) => (
              <CardGroupItem
                key={label}
                href={applicationHref('/application/users', applicationId, {
                  ...(mode ? { mode } : {}),
                  ...(activeSince ? { activeSince } : {}),
                })}
                className="min-h-32 items-start"
              >
                <div className="grid w-full gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">{label}</span>
                    <StatIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                  <span className="text-2xl font-bold">{value.toLocaleString()}</span>
                  <span className="text-xs text-muted-foreground">{description}</span>
                </div>
              </CardGroupItem>
            ))}
        </CardGroup>
      ) : null}

      {managementCards.length > 0 ? (
        <div className="grid gap-3">
          <h2 className="font-semibold tracking-tight text-lg leading-7">Manage Application</h2>
          <CardGroup>
            {managementCards.map((card) => (
              <CardGroupItem
                key={card.key}
                href={card.href}
                iconKey={getManagementCardIcon(card.key)}
                title={card.title}
                description={card.description}
              />
            ))}
          </CardGroup>
        </div>
      ) : null}

      {permissions.canDeleteApplication && (
        <ApplicationDangerZone deleteAction={deleteAction} />
      )}
    </div>
  );
}
