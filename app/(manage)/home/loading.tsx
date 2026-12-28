import { CardGroupSkeleton } from '@/components/ui/card-group';
import { Card, CardContent } from '@neup/components/ui/card';
import { TitleSet } from '@neup/components/elements/titleset';

/** Shows the stable dashboard headings while account data and dashboard cards load. */
export default function HomeLoading() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading dashboard">
      <section className="space-y-4">
        <TitleSet
          level={1}
          title="Homepage"
          subtitle="Your account dashboard."
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <Card className="animate-pulse">
          <CardContent className="flex min-h-16 items-center gap-4 p-4">
            <div className="h-12 w-12 rounded-lg bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-40 rounded bg-muted" />
              <div className="h-4 w-64 max-w-full rounded bg-muted/60" />
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-2">
        <TitleSet
          level={2}
          title="Account Updates"
          subtitle="Your most recent and important alerts."
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={2} />
      </section>

      <section className="space-y-2">
        <TitleSet
          level={2}
          title="Account Settings"
          subtitle="Manage your account security and preferences."
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={3} />
      </section>

      <section className="space-y-2">
        <TitleSet
          level={2}
          title="Billing"
          subtitle="Manage your subscription and payment details."
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroupSkeleton count={2} />
      </section>

      <section className="space-y-2">
        <TitleSet
          level={2}
          title="System Overview"
          subtitle="A snapshot of accounts and permissions across the platform."
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
        <Card className="animate-pulse">
          <CardContent className="grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-3">
                <div className="h-4 w-28 rounded bg-muted" />
                <div className="h-8 w-20 rounded bg-muted" />
                <div className="h-3 w-36 max-w-full rounded bg-muted/60" />
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <CardGroupSkeleton count={4} />
      <CardGroupSkeleton count={3} />
    </main>
  );
}
