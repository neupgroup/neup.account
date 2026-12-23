import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { TitleSet } from '@neup/components/elements/titleset';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { Skeleton } from '@neup/components/ui/skeleton';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getUserDetails } from '@/services/manage/users';
import { getManagedAccountAccessMembers } from '@/services/manage/users';
import { checkPermissions } from '@/services/user';
import { getManagedAccountSecurityOverview } from '@/services/manage/security/managed-account';
import { ResetLinkManager } from './reset-link-manager';
import { SessionExpirationManager } from './session-expiration-manager';
import { ForcedPasswordChangeManager } from './forced-password-change-manager';
import { AuthenticatorManager } from './authenticator-manager';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

// Describe account security settings without exposing authentication secrets.
export default async function ManagedAccountSecurityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
}) {
  const { id } = await params;
  const { workingProfile } = await searchParams;
  const [canView, userDetails] = await Promise.all([
    checkPermissions(['root.account.view']),
    getUserDetails(id),
  ]);

  if (!canView || !userDetails) notFound();

  const security = await getManagedAccountSecurityOverview(userDetails.accountId);
  const directGrants = await getManagedAccountAccessMembers(userDetails.accountId);

  return (
    <div className="grid gap-8">
      <div className="space-y-4">
        <Link
          href={withWorkingProfile(`/manage/${id}`, workingProfile)}
          className="inline-flex items-center gap-2 pl-0 text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Go back
        </Link>
        <TitleSet
          level={1}
          title="Account Security"
          subtitle={`Review sign-in security and recent activity for @${userDetails.neupId}.`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </div>

      <CardGroup>
        <ResetLinkManager accountId={userDetails.accountId} groupPosition="first" />
        <SessionExpirationManager accountId={userDetails.accountId} groupPosition="middle" />
        <AuthenticatorManager accountId={userDetails.accountId} enabled={security.hasAuthenticator} groupPosition="middle" />
        <ForcedPasswordChangeManager accountId={userDetails.accountId} groupPosition="last" />
      </CardGroup>

      <section className="grid gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Access and control</h2>
          <p className="text-sm text-muted-foreground">Direct grants to this account.</p>
        </div>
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
      </section>

      <section className="grid gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Recent account activity</h2>
          <p className="text-sm text-muted-foreground">Latest recorded account events.</p>
        </div>
        {security.latestActivity.length ? (
          <CardGroup>
            {security.latestActivity.map((activity) => (
              <CardGroupItem
                key={activity.id}
                iconKey="activity"
                title={activity.action}
                description={`${activity.status} · ${activity.ip || 'Unknown IP'}${activity.geolocation ? ` · ${activity.geolocation}` : ''}`}
                trailing={<time className="shrink-0 text-xs text-muted-foreground">{new Date(activity.timestamp).toLocaleString()}</time>}
              />
            ))}
          </CardGroup>
        ) : <p className="text-sm text-muted-foreground">No account activity has been recorded.</p>}
      </section>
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
