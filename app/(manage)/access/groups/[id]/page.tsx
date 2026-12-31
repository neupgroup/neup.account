import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Card, CardContent } from '@neup/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@neup/components/ui/avatar';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getJoinedGroupDetail } from '@/services/manage/groups';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { AccountAssetsList } from '../../assetAccounts/accounts-page-view';
import { LeaveGroupButton } from './leave-group-button';

export const metadata: Metadata = formMetadata({ title: 'Group Details' });

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ workingProfile?: string }> };

/** Displays membership details and the active owners, managers, and members. */
export default async function JoinedGroupPage({ params, searchParams }: PageProps) {
  const [{ id }, { workingProfile }] = await Promise.all([params, searchParams]);
  const group = await getJoinedGroupDetail(decodeURIComponent(id), workingProfile);
  if (!group) notFound();
  const canViewAssets = ['owner', 'ownerDependent', 'guardian', 'dependent', 'self'].includes(group.group.role);
  const assets = canViewAssets ? await getDirectAccountAssets(group.group.id) : [];

  return (
    <main className="grid gap-8">
      <BackButton backsTo={workingProfile ? `/access/groups?workingProfile=${encodeURIComponent(workingProfile)}` : '/access/groups'} />
      <TitleSet level={1} title={group.group.name} subtitle="Group membership and team." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <Card>
        <CardContent className="grid gap-3 p-6 sm:grid-cols-2">
          <div><p className="text-sm text-muted-foreground">Your role</p><p className="font-medium capitalize">{group.group.isOwnGroup ? 'Your Group' : group.group.role}</p></div>
          <div><p className="text-sm text-muted-foreground">Joined</p><p className="font-medium">{group.group.joinedAt.toLocaleDateString()}</p></div>
        </CardContent>
      </Card>
      <section className="grid gap-3">
        <TitleSet level={2} title="Group team" subtitle="Owners, managers, and members of this group." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
        <CardGroup>
          {group.members.length ? group.members.map((member) => (
            <CardGroupItem
              key={member.accountId}
              title={member.name}
              description={`${member.role} · Joined ${member.joinedAt.toLocaleDateString()}`}
              leading={(
                <Avatar>
                  <AvatarImage src={member.image ?? undefined} alt={member.name} />
                  <AvatarFallback>{member.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
              )}
            />
          )) : (
            <CardGroupItem title="No active team members" description="No active team members are listed for this group." />
          )}
        </CardGroup>
      </section>
      {canViewAssets && (
        <section className="grid gap-3">
          <TitleSet level={2} title="Group assets" subtitle="Accounts attached directly to this group." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <AccountAssetsList
            assets={assets}
            hrefForAsset={(assetId) => `/access/assetAccounts/${encodeURIComponent(assetId)}?selectedProfile=${encodeURIComponent(group.group.id)}`}
            emptyTitle="No group assets"
            emptyDescription="Accounts attached directly to this group will appear here."
          />
        </section>
      )}
      {group.currentMemberCanLeave && <div><LeaveGroupButton groupId={group.group.id} groupName={group.group.name} /></div>}
    </main>
  );
}
