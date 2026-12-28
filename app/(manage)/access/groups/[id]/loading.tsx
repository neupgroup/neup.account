import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Card, CardContent } from '@neup/components/ui/card';

/** Shows fixed group detail headings while membership data loads. */
export default function JoinedGroupLoading() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading group details">
      <BackButton backsTo="/access/groups" />
      <TitleSet level={1} title="Group details" subtitle="Group membership and team." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <Card className="animate-pulse"><CardContent className="grid gap-4 p-6 sm:grid-cols-2"><div className="h-12 rounded bg-muted" /><div className="h-12 rounded bg-muted" /></CardContent></Card>
      <section className="grid gap-3">
        <TitleSet level={2} title="Group team" subtitle="Owners, managers, and members of this group." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
        <Card className="animate-pulse"><CardContent className="space-y-4 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-14 rounded bg-muted" />)}</CardContent></Card>
      </section>
    </main>
  );
}
