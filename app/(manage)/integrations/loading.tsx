import { Suspense } from 'react';
import { Card } from '@neup/components/ui/card';
import { TitleSet } from '@neup/components/elements/titleset';
import { IntegrationsLoadingBackButton } from './integrations-loading-back-button';

/** Shows the integrations heading while connected account cards load. */
export default function IntegrationsLoading() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading integrations">
      <Suspense fallback={null}>
        <IntegrationsLoadingBackButton />
      </Suspense>
      <TitleSet
        level={1}
        title="Integrations"
        subtitle="Connect your accounts from other platforms to NeupID for a seamless experience."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <Card className="animate-pulse divide-y">
        {[0, 1].map((item) => (
          <div key={item} className="flex min-h-20 items-center gap-4 px-4 py-4">
            <div className="h-5 w-5 flex-shrink-0 rounded bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 rounded bg-muted" />
              <div className="h-3 w-64 max-w-full rounded bg-muted/60" />
            </div>
            <div className="h-5 w-5 rounded bg-muted" />
          </div>
        ))}
      </Card>
    </main>
  );
}
