import { redirect } from 'next/navigation';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { AppWindow } from '@/components/icons';
import { getAuthSignPageData } from '@/services/account/signPage';
import Image from 'next/image';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

type SignPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// ── App logo + name ───────────────────────────────────────────────────────────

function AppIdentity({ icon, name }: { icon: string | null; name: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted/40 overflow-hidden">
        {icon ? (
          <Image
            src={icon}
            alt={name}
            width={28}
            height={28}
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <AppWindow className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </div>
      <p className="text-sm font-medium leading-none">{name}</p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function AuthSignPage({ searchParams }: SignPageProps) {
  const resolvedSearchParams = await searchParams;
  const pageData = await getAuthSignPageData(resolvedSearchParams);

  if (pageData.redirectTo) {
    redirect(pageData.redirectTo);
  }

  const {
    step,
    application,
    displayAppName,
    appIcon,
    userDisplayName,
    hasActiveSession,
    startPageUrl,
    cancelUrl,
    continueUrl,
    accessItems,
    policies,
    profileNextUrl,
    accessNextUrl,
    accessBackUrl,
    termsBackUrl,
  } = pageData;

  // ── Not signed in ─────────────────────────────────────────────────────────
  if (!hasActiveSession) {
    return (
      <div className="flex min-h-screen items-start justify-center bg-card md:bg-background md:items-center">
        <Card className="mx-auto max-w-lg w-full border-0 shadow-none md:border md:shadow-sm">
          <CardHeader>
            <AppIdentity icon={appIcon} name={displayAppName} />
            <div className="pt-4 space-y-1">
              <CardTitle className="font-headline text-2xl leading-8">Sign in to continue</CardTitle>
              <CardDescription className="text-sm leading-6">
                Sign in with your NeupID to continue to{' '}
                <span className="font-medium text-foreground">{displayAppName}</span>.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent><CardGroup><CardGroupItem href={startPageUrl} title="Sign In or Create Account" description="Continue with your NeupID." /></CardGroup></CardContent>
        </Card>
      </div>
    );
  }

  // ── Step 1: Welcome / Profile ─────────────────────────────────────────────
  if (step === 'profile') {
    return (
      <div className="flex min-h-screen items-start justify-center bg-card md:bg-background md:items-center">
        <Card className="mx-auto max-w-lg w-full border-0 shadow-none md:border md:shadow-sm">
          <CardHeader>
            <AppIdentity icon={appIcon} name={displayAppName} />
            <div className="pt-4 space-y-1">
              <CardTitle className="font-headline text-2xl leading-8">
                Welcome, {userDisplayName}
              </CardTitle>
              <CardDescription className="text-sm leading-6">
                <span className="font-medium text-foreground">{displayAppName}</span>
                {' '}is requesting access to your basic information.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <CardGroup>
              <CardGroupItem href={cancelUrl} title="Cancel" description="Return without continuing." />
              <CardGroupItem href={profileNextUrl} title="Continue" description="Review the requested account access." />
            </CardGroup>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Step 2: Access ────────────────────────────────────────────────────────
  if (step === 'access') {
    return (
      <div className="flex min-h-screen items-start justify-center bg-card md:bg-background md:items-center">
        <Card className="mx-auto max-w-lg w-full border-0 shadow-none md:border md:shadow-sm">
          <CardHeader>
            <AppIdentity icon={appIcon} name={displayAppName} />
            <div className="pt-4 space-y-1">
              <CardTitle className="font-headline text-2xl leading-8">Data Access</CardTitle>
              <CardDescription className="text-sm leading-6">
                <span className="font-medium text-foreground">{displayAppName}</span>
                {' '}will have access to the following information from your account.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ul className="rounded-lg border divide-y overflow-hidden">
              {accessItems.map((item) => (
                <li key={item} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <CardGroup>
              <CardGroupItem href={accessBackUrl} title="Back" description="Return to the account overview." />
              <CardGroupItem href={accessNextUrl} title="Continue" description="Review the application terms." />
            </CardGroup>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Step 3: Terms ─────────────────────────────────────────────────────────
  if (step === 'terms') {
    const hasPolicies = policies.length > 0;

    return (
      <div className="flex min-h-screen items-start justify-center bg-card md:bg-background md:items-center">
        <Card className="mx-auto max-w-lg w-full border-0 shadow-none md:border md:shadow-sm">
          <CardHeader>
            <AppIdentity icon={appIcon} name={displayAppName} />
            <div className="pt-4 space-y-1">
              <CardTitle className="font-headline text-2xl leading-8">Terms &amp; Conditions</CardTitle>
              <CardDescription className="text-sm leading-6">
                By continuing, you agree to the following terms and conditions set by{' '}
                <span className="font-medium text-foreground">{displayAppName}</span>.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="max-h-60 overflow-y-auto">
              <CardGroup>
              {hasPolicies ? (
                policies.map((p) => (
                  <CardGroupItem key={p.name} title={p.name} description={<span className="whitespace-pre-wrap">{p.policy}</span>} />
                ))
              ) : (
                <CardGroupItem title="Terms and data usage" description="By continuing, you agree to this application’s terms and data usage rules." />
              )}
              </CardGroup>
            </div>
            <CardGroup>
              <CardGroupItem href={termsBackUrl} title="Back" description="Review requested data again." />
              <CardGroupItem href={continueUrl} title="Agree & Continue" description="Continue with the authorization." />
            </CardGroup>
          </CardContent>
        </Card>
      </div>
    );
  }

  redirect(startPageUrl);
}
