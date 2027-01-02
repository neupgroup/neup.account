import React from 'react';
import { StartPageComponent } from './start-page-component';
import { GuestAccountInitializer } from './guest-initializer';
import { getAuthStartPageData } from '@/app/auth/start/_lib/page-data';

type StartPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function StartPage({ searchParams }: StartPageProps) {
  const resolvedSearchParams = await searchParams;
  const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const pageData = await getAuthStartPageData({
    application: firstValue(resolvedSearchParams.application),
    authenticatesTo: firstValue(resolvedSearchParams.authenticatesTo) || firstValue(resolvedSearchParams.authenticatesto),
  });
  
  return (
    <React.Suspense fallback={<div>Loading...</div>}>
      {/* Creates a guest account in auth_acc if none exists.
          Must be a client component + Server Action — cookies cannot be
          set from Server Components or layouts. */}
      <GuestAccountInitializer />
      <StartPageComponent
        accounts={pageData.accounts}
        hasActiveSession={pageData.hasActiveSession}
        appName={pageData.appName}
        firstPartyAppRedirectUrl={pageData.firstPartyAppRedirectUrl}
      />
    </React.Suspense>
  )
}
