import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Image from 'next/image';
import { BackButton } from '@neup/components/elements/backButton';
import { Card, CardContent } from '@neup/components/ui/card';
import { Badge } from '@neup/components/ui/badge';
import { TitleSet } from '@neup/components/elements/titleset';
import { UserCircle } from '@/components/icons';
import { getActiveAccountId } from '@/services/account/verify';
import { getUserProfile } from '@/services/user';
import { getMyDirectRoles } from '@/services/manage/access';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { ACCESS_TEAM_VIEW_PERMISSIONS } from '@/inapp/permissions/access-view-permissions';
import { formMetadata } from '@neup/core/metadata';

export const metadata: Metadata = formMetadata({ title: 'My Access Roles' });

const NEUPID_LOGO = 'https://neupgroup.com/assets/branding/neup.group/logo.svg';
const FALLBACK_PHOTO = 'https://neupgroup.com/assets/user.png';

function PlatformAvatar({ userPhoto, platformName }: { userPhoto: string; platformName: string }) {
  return (
    <span className="relative flex h-14 w-14 shrink-0">
      <span className="flex h-14 w-14 overflow-hidden rounded-full bg-muted">
        <Image src={userPhoto} alt="User photo" width={56} height={56} className="h-full w-full object-cover" />
      </span>
      <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center overflow-hidden rounded-full bg-background ring-2 ring-background">
        <Image src={NEUPID_LOGO} alt={platformName} width={20} height={20} className="h-full w-full object-contain" />
      </span>
    </span>
  );
}

function EmptyRoles({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <UserCircle className="h-6 w-6 text-muted-foreground" />
        </span>
        <p className="font-medium">No roles assigned</p>
        <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
      </CardContent>
    </Card>
  );
}

/** Shows one role grant on the current account. */
function RoleCard({ roleName, roleDescription, displayName }: { roleName: string; roleDescription?: string; displayName: string }) {
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="grid min-w-0 gap-1">
        <div className="flex items-center gap-2">
          <p className="text-base font-semibold">{roleName}</p>
          <Badge variant="secondary" className="text-xs font-normal">Account role</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Assigned to <span className="font-medium text-foreground">{displayName}</span>
          {roleDescription && <> · {roleDescription}</>}
        </p>
      </div>
    </div>
  );
}

/** Renders the account's active role grants. */
export default async function RolePage({ searchParams }: { searchParams: Promise<{ member_id?: string; workingProfile?: string }> }) {
  await requireAnyPermission404([...ACCESS_TEAM_VIEW_PERMISSIONS]);
  const { member_id: memberAccountId, workingProfile } = await searchParams;
  if (memberAccountId) {
    const params = new URLSearchParams({ account: memberAccountId });
    if (workingProfile) params.set('workingProfile', workingProfile);
    redirect(`/access/assignment?${params.toString()}`);
  }

  const accountId = await getActiveAccountId();
  if (!accountId) notFound();
  const [data, profile] = await Promise.all([getMyDirectRoles(accountId), getUserProfile(accountId)]);
  if (!data) notFound();

  const userPhoto = profile?.accountPhoto ?? FALLBACK_PHOTO;
  const displayName = profile?.nameDisplay ?? data.myName;
  return (
    <main className="grid gap-6">
      <BackButton backsTo="/access" />
      <header className="flex items-center gap-4">
        <PlatformAvatar userPhoto={userPhoto} platformName="NeupID" />
        <div>
          <TitleSet level={1} title={displayName} subtitle="Roles assigned to you." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
        </div>
      </header>
      {data.roles.length > 0 ? (
        <Card><CardContent className="divide-y p-0">{data.roles.map((role, index) => <RoleCard key={`${role.roleId}-${index}`} roleName={role.roleName} roleDescription={role.roleDescription} displayName={displayName} />)}</CardContent></Card>
      ) : <EmptyRoles message="You have no direct roles assigned on this account." />}
    </main>
  );
}

/** Mirrors the page's header and role-card structure while data loads. */
export function RolePageSkeleton() {
  return <main className="grid gap-6" aria-busy="true" aria-label="Loading account roles"><div className="h-5 w-24 rounded bg-muted" /><div className="h-14 w-64 rounded bg-muted" /><div className="h-32 rounded-xl bg-muted/60" /></main>;
}
