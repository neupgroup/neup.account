import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { Card, CardContent } from '@neup/components/ui/card';
import { AppWindow, Users } from '@/components/icons';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getConnectionPageData } from '@/services/manage/access/connection-actions';
import { formMetadata } from '@neup/core/metadata';
import { ACCESS_CONNECTION_VIEW_PERMISSIONS } from '@/inapp/permissions/access-view-permissions';
import { permission } from '@neup/logica/permission';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getPersonalAccountId } from '@/services/account/verify';
import { isSelfIndividualOrDependentAccount } from '@/services/manage/people/access-policy';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { TitleSet } from '@neup/components/elements/titleset';

export const metadata: Metadata = formMetadata({ title: 'Applications Connected' });

const pagePermissions = [
  permission('access.connection.view.self', 'for_individual', 'page'),
];

type PageProps = {
  searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string; application?: string; portfolio?: string }>;
};

function buildAccessHref(
  pathname: string,
  context: { selectedProfile?: string; mode?: string; workingProfile?: string },
) {
  const params = new URLSearchParams();
  if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
  if (context.mode) params.set('mode', context.mode);
  if (context.workingProfile) params.set('workingProfile', context.workingProfile);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

function StatusDot({ status }: { status: string }) {
  const color =
    status === 'active'
      ? 'bg-emerald-500'
      : status === 'paused'
      ? 'bg-amber-500'
      : 'bg-muted-foreground';

  return (
    <span
      className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`}
      aria-label={status}
      title={status}
    />
  );
}

function AccessSummary({ accessCount }: { accessCount: number }) {
  const others = Math.max(accessCount - 1, 0);
  return (
    <span className="text-xs leading-4 text-muted-foreground">
      You and {others} others.
    </span>
  );
}

export default async function ConnectionPage({ searchParams }: PageProps) {
  const { selectedProfile, mode, workingProfile, application, portfolio: portfolioId } = await searchParams;
  const personalAccountId = await getPersonalAccountId();
  const isViewingOwnIndividualOrDependent = Boolean(
    personalAccountId &&
    (!selectedProfile || selectedProfile === personalAccountId) &&
    (!workingProfile || workingProfile === personalAccountId) &&
    await isSelfIndividualOrDependentAccount(),
  );
  const accessContext = await resolveAccessProfileContext({
    selectedProfile,
    workingProfile,
    requiredPermissions: isViewingOwnIndividualOrDependent ? [] : ACCESS_CONNECTION_VIEW_PERMISSIONS,
  });

  if (!accessContext) {
    notFound();
  }

  const hrefContext = { selectedProfile: accessContext.selectedProfile, mode, workingProfile };
  if (portfolioId && personalAccountId) {
    const portfolio = await getAccountPortfolio(personalAccountId, portfolioId);
    if (!portfolio) notFound();
    const connections = portfolio.assets.filter((asset) => asset.type === 'connection' && asset.childConnection);
    return (
      <div className="grid gap-8">
        <BackButton backsTo={buildAccessHref(`/access?portfolio=${encodeURIComponent(portfolio.id)}`, hrefContext)} />
        <TitleSet level={1} title={`${portfolio.name} · Connections`} subtitle="Connections added to this portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        {connections.length ? (
          <CardGroup>
            {connections.map((asset) => (
              <CardGroupItem
                key={asset.id}
                iconKey="appWindow"
                title={asset.childConnection!.application.name}
                description={`Connected to ${asset.childConnection!.account.displayName || 'account'} · ${asset.status}`}
              />
            ))}
          </CardGroup>
        ) : (
          <CardGroup><CardGroupItem title="No connections in this portfolio" description="Connections added to this portfolio will appear here." /></CardGroup>
        )}
      </div>
    );
  }
  const allConnections = await getConnectionPageData(accessContext.selectedProfile, {
    skipPermissionCheck: isViewingOwnIndividualOrDependent,
  });
  const connections = application
    ? allConnections.filter((connection) => connection.appId === application)
    : allConnections;

  return (
    <div className="grid gap-8">
      <BackButton backsTo={buildAccessHref('/access', hrefContext)} />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-bold tracking-tight text-2xl leading-8">Applications Connected</h1>
          <p className="mt-1 text-muted-foreground text-sm leading-6">
            Applications connected to your account.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs text-muted-foreground">
          <AppWindow className="h-3.5 w-3.5" />
          <span>{connections.length}</span>
        </div>
      </div>

      {connections.length > 0 ? (
        <CardGroup>
          {connections.map((connection) => (
            <CardGroupItem
              key={connection.id}
              href={buildAccessHref(`/access/connections/${connection.id}`, hrefContext)}
              iconKey="appWindow"
              title={connection.appName}
              description={connection.appDescription || `Connected application · ${connection.appId}`}
              trailing={(
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <span className="inline-flex items-center gap-2 text-xs capitalize text-muted-foreground">
                    <StatusDot status={connection.connectionStatus} />
                    {connection.connectionStatus}
                  </span>
                  <AccessSummary accessCount={connection.accessCount} />
                </div>
              )}
            />
          ))}
        </CardGroup>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <AppWindow className="h-6 w-6 text-muted-foreground" />
            </span>
            <div>
              <p className="text-sm font-medium">No connections yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Connect an application first to see it here.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
