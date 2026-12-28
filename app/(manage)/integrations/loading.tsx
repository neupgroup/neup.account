import { Suspense } from 'react';
import { CardGroupSkeleton } from '@/components/ui/card-group';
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
      <CardGroupSkeleton count={2} />
    </main>
  );
}
