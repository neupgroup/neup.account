import { redirect } from 'next/navigation';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { AppWindow } from '@/components/icons';
import { getAuthSignPageData } from '@/app/auth/sign/_lib/page-data';
import Image from 'next/image';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getSignAccountChoices } from '@/services/account/signAccountChoices';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { getActiveSession } from '@/services/account/verify';
import { getServerAuthContext } from '@/inapp/auth/callbacks';
import { AccessFieldSelection } from '@/components/auth/access-field-selection';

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
  const stepValue = resolvedSearchParams.step;
  const routeStep = Array.isArray(stepValue) ? stepValue[0] : stepValue;
  if (routeStep === 'chooseAccount' || routeStep === 'consentRequest') {
    const choicesData = await getSignAccountChoices();
    if (!choicesData.signedIn) redirect('/auth/start');
    return (
      <div className="flex min-h-screen items-start justify-center bg-card md:items-center md:bg-background">
        <Card className="mx-auto w-full max-w-lg border-0 shadow-none md:border md:shadow-sm">
          <CardHeader>
            <CardTitle className="font-headline text-2xl leading-8">Choose an account</CardTitle>
            <CardDescription className="text-sm leading-6">Select the account you want to authorize for {getServerAuthContext(resolvedSearchParams).appId ? 'this application' : 'this sign-in'}.</CardDescription>
          </CardHeader>
          <CardContent>
            {choicesData.choices.length > 0 ? <CardGroup>
              {choicesData.choices.map((choice) => <CardGroupItem key={choice.id} href={buildStepHref(resolvedSearchParams, 'profile', { account: choice.id, skipAccountCheck: '1' })} leading={<LetterDisplayImage src={choice.image} displayName={choice.name} alt={choice.name} imageClassName="object-cover" className="h-11 w-11 shrink-0 rounded-full ring-1 ring-border/60" />} title={choice.name} description={`Account${choice.role ? ` · ${choice.role}` : ''}`} />)}
            </CardGroup> : <CardGroup><CardGroupItem title="No eligible accounts were found." description="Sign in with an account that belongs to this group." /></CardGroup>}
          </CardContent>
        </Card>
      </div>
    );
  }

  const authContext = getServerAuthContext(resolvedSearchParams);
  if (authContext.appId && authContext.authenticatesTo && !resolvedSearchParams.account && routeStep !== 'requestDenied') {
    const session = await getActiveSession();
    if (session) redirect(buildStepHref(resolvedSearchParams, 'chooseAccount', {}));
  }

  const pageData = await getAuthSignPageData(routeStep === 'requestDenied'
    ? { ...resolvedSearchParams, skipAccountCheck: '1' }
    : resolvedSearchParams);

  if (routeStep === 'requestDenied') {
    redirect(pageData.denyUrl);
  }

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
            <AccessFieldSelection fields={accessItems} continueUrl={accessNextUrl} />
            <CardGroup><CardGroupItem href={accessBackUrl} title="Back" description="Return to the account overview." /></CardGroup>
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

/** Builds a same-route auth step URL while preserving the application callback context. */
function buildStepHref(
  searchParams: Record<string, string | string[] | undefined>,
  step: string,
  extra: Record<string, string>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'step' || key === 'app' || key === 'appId' || key === 'appid' || key === 'purpose' || key === 'authenticatesto' || key in extra || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  query.set('step', step);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  return `/auth/sign?${query.toString()}`;
}
