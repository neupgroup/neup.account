import { notFound } from 'next/navigation';
import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { Skeleton } from '@neup/components/ui/skeleton';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getUserDetails } from '@/services/manage/users';
import { getManagedAccountAccessMembers } from '@/services/manage/users';
import { checkPermissions } from '@/services/user';
import prisma from '@neup/core/database/prisma';

// Load a managed account's security overview without returning credential values.
async function getManagedAccountSecurity(accountId: string) {
  const [authMethods, activeSessions, latestActivity] = await Promise.all([
    prisma.authnMethod.findMany({
      where: { accountId, status: 'active' },
      select: { type: true },
    }),
    prisma.authnSession.count({
      where: { accountId, validTill: { gt: new Date() } },
    }),
    prisma.activity.findMany({
      where: { memberId: accountId },
      orderBy: { timestamp: 'desc' },
      take: 5,
      select: { id: true, action: true, status: true, timestamp: true, ip: true, geolocation: true },
    }),
  ]);

  return {
    hasPassword: authMethods.some((method) => method.type === 'password'),
    hasAuthenticator: authMethods.some((method) => method.type === 'totpToken'),
    hasBackupCodes: authMethods.some((method) => method.type === 'backupCodes'),
    activeSessions,
    latestActivity,
  };
}

// Describe account security settings without exposing authentication secrets.
export default async function ManagedAccountSecurityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [canView, userDetails] = await Promise.all([
    checkPermissions(['root.account.view']),
    getUserDetails(id),
  ]);

  if (!canView || !userDetails) notFound();

  const security = await getManagedAccountSecurity(userDetails.accountId);
  const directGrants = await getManagedAccountAccessMembers(userDetails.accountId);

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <BackButton backsTo={`/manage/${id}`} />
        <TitleSet
          level={1}
          title="Account Security"
          subtitle={`Review sign-in security and recent activity for @${userDetails.neupId}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1"><CardTitle className="text-base">Password</CardTitle><CardDescription>Primary sign-in method</CardDescription></div>
            <KeyRound className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent><p className="text-sm font-medium">{security.hasPassword ? 'Configured' : 'Not configured'}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1"><CardTitle className="text-base">Authenticator</CardTitle><CardDescription>Two-factor sign-in</CardDescription></div>
            <ShieldCheck className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent><p className="text-sm font-medium">{security.hasAuthenticator ? 'Enabled' : 'Not enabled'}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1"><CardTitle className="text-base">Active sessions</CardTitle><CardDescription>Sessions not yet expired</CardDescription></div>
            <MonitorSmartphone className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent><p className="text-sm font-medium">{security.activeSessions}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recovery and sign-in safeguards</CardTitle>
          <CardDescription>Configured security methods for this account.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <p className="flex items-center justify-between rounded-md border p-3"><span>Backup codes</span><span className="text-muted-foreground">{security.hasBackupCodes ? 'Available' : 'Not configured'}</span></p>
          <p className="flex items-center justify-between rounded-md border p-3"><span>Authenticator app</span><span className="text-muted-foreground">{security.hasAuthenticator ? 'Enabled' : 'Not enabled'}</span></p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Access and control</CardTitle>
          <CardDescription>Direct grants to this account.</CardDescription>
        </CardHeader>
        <CardContent>
          {directGrants.length ? (
            <CardGroup>
              {directGrants.map((grant) => (
                <CardGroupItem
                  key={grant.accountId}
                  iconKey="access"
                  title={grant.displayName}
                  description={`@${grant.neupId} · ${grant.roles.map((role) => role.name).join(', ')}`}
                  trailing={<span className="shrink-0 text-xs text-muted-foreground">{grant.grantCount} {grant.grantCount === 1 ? 'grant' : 'grants'}</span>}
                />
              ))}
            </CardGroup>
          ) : (
            <CardGroup>
              <CardGroupItem
                iconKey="access"
                title="No one has direct access"
                description="There are no direct grants to this account."
              />
            </CardGroup>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent account activity</CardTitle>
          <CardDescription>Latest recorded account events.</CardDescription>
        </CardHeader>
        <CardContent>
          {security.latestActivity.length ? (
            <ul className="divide-y">
              {security.latestActivity.map((activity) => (
                <li key={activity.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto]">
                  <div><p className="font-medium">{activity.action}</p><p className="text-muted-foreground">{activity.status} · {activity.ip || 'Unknown IP'}{activity.geolocation ? ` · ${activity.geolocation}` : ''}</p></div>
                  <time className="text-muted-foreground">{new Date(activity.timestamp).toLocaleString()}</time>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No account activity has been recorded.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

// Keep a route-level loading skeleton aligned with the security overview cards.
export function ManagedAccountSecuritySkeleton() {
  return (
    <div className="grid gap-8">
      <div className="space-y-4"><Skeleton className="h-8 w-28" /><Skeleton className="h-8 w-56" /><Skeleton className="h-5 w-80" /></div>
      <div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-32 rounded-xl" />)}</div>
      <Skeleton className="h-48 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
