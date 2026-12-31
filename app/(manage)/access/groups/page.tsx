import type { Metadata } from 'next';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getJoinedGroups } from '@/services/manage/groups';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';

export const metadata: Metadata = formMetadata({ title: 'My Groups' });

/** Lists groups where the signed-in account currently has an active membership. */
export default async function JoinedGroupsPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const groups = await getJoinedGroups(workingProfile);
  return (
    <main className="grid gap-8">
      <BackButton backsTo="/access" />
      <TitleSet level={1} title="My Groups" subtitle="Groups you have joined and can access." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      {groups.length ? (
        <CardGroup>
          {groups.map((group) => (
            <CardGroupItem
              key={group.id}
              href={`/access/groups/${encodeURIComponent(group.id)}${workingProfile ? `?workingProfile=${encodeURIComponent(workingProfile)}` : ''}`}
              title={group.name}
              description={`${group.isOwnGroup ? 'Your Group' : `${group.role.charAt(0).toUpperCase()}${group.role.slice(1)}`} · Joined ${group.joinedAt.toLocaleDateString()}`}
              leading={
                <LetterDisplayImage
                  src={group.image?.includes('/_plain_') ? null : group.image}
                  displayName={group.name}
                  alt={`${group.name} group image`}
                  imageClassName="object-cover"
                  className="h-11 w-11 shrink-0 rounded-lg ring-1 ring-border/60"
                />
              }
            />
          ))}
        </CardGroup>
      ) : (
        <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">You haven&apos;t joined any groups.</p>
      )}
    </main>
  );
}
