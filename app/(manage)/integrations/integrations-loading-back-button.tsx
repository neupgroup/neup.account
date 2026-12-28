'use client';

import { useSearchParams } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';

/** Keeps the access-page context on the loading state's back link. */
export function IntegrationsLoadingBackButton() {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  return <BackButton backsTo={`/access${query ? `?${query}` : ''}`} />;
}
