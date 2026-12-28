import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroupSkeleton } from '@/components/ui/card-group';

/** Shows the groups page title while memberships load. */
export default function JoinedGroupsLoading() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading groups">
      <BackButton backsTo="/access" />
      <TitleSet level={1} title="My Groups" subtitle="Groups you have joined and can access." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <CardGroupSkeleton count={3} />
    </main>
  );
}
