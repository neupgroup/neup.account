import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { getAuthorizePageData } from '@/services/account/authorizePage';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

type AuthorizePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Renders account selection and authorization request steps. */
export default async function AuthorizePage({ searchParams }: AuthorizePageProps) {
  const params = await searchParams;
  const stepValue = params.step;
  const step = Array.isArray(stepValue) ? stepValue[0] : stepValue;
  const pageData = await getAuthorizePageData();

  if (!pageData.signedIn) redirect('/auth/start');

  if (step === 'requestDenied') {
    return <AuthorizationCard title="Request denied" description="You denied the authorization request.">
      <CardGroup><CardGroupItem href="/auth/start" title="Return to NeupID" description="Go back to your account." /></CardGroup>
    </AuthorizationCard>;
  }

  if (step === 'consentRequest') {
    return <AuthorizationCard title="Review authorization" description="Choose an account to continue with the authorization request.">
      <CardGroup>
        {pageData.choices.map((choice) => <CardGroupItem key={choice.id} href={`/auth/sign?step=profile&account=${encodeURIComponent(choice.id)}&type=${choice.type}`} leading={<LetterDisplayImage src={choice.image} displayName={choice.name} alt={choice.name} imageClassName="object-cover" className="h-11 w-11 shrink-0 rounded-full ring-1 ring-border/60" />} title={choice.name} description={`Account${choice.role ? ` · ${choice.role}` : ''}`} />)}
        <CardGroupItem href="/auth/authorize?step=requestDenied" title="Deny request" description="Decline this authorization request." />
      </CardGroup>
    </AuthorizationCard>;
  }

  return <AuthorizationCard title="Choose an account" description="Select an account that you manage or belong to.">
    {pageData.choices.length > 0 ? <CardGroup>
      {pageData.choices.map((choice) => <CardGroupItem key={choice.id} href={`/auth/authorize?step=consentRequest&account=${encodeURIComponent(choice.id)}&type=${choice.type}`} leading={<LetterDisplayImage src={choice.image} displayName={choice.name} alt={choice.name} imageClassName="object-cover" className="h-11 w-11 shrink-0 rounded-full ring-1 ring-border/60" />} title={choice.name} description={`Account${choice.role ? ` · ${choice.role}` : ''}`} />)}
    </CardGroup> : <CardGroup><CardGroupItem title="No eligible accounts were found." description="Sign in with an account that belongs to this group." /></CardGroup>}
  </AuthorizationCard>;
}

/** Keeps authorization step content inside the shared auth card layout. */
function AuthorizationCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <div className="flex min-h-screen items-start justify-center bg-card md:items-center md:bg-background"><Card className="mx-auto w-full max-w-lg border-0 shadow-none md:border md:shadow-sm"><CardHeader><CardTitle className="font-headline text-2xl leading-8">{title}</CardTitle><CardDescription className="text-sm leading-6">{description}</CardDescription></CardHeader><CardContent className="grid gap-4">{children}</CardContent></Card></div>;
}
