'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@neup/core/hooks/useToast';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { CheckCircle2 } from '@/components/icons';
import { createManagedApplication, resolveAvailableApplicationId } from '@/services/applications/manage';
import { redirectInApp } from '@neup/core/helpers/link/navigation';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';
import { isValidApplicationId, normalizeApplicationIdInput } from '@/services/applications/identifiers';

type AvailabilityState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available' }
  | { status: 'error'; error: string };

/** Creates an application after checking its requested identifier is available. */
export function ApplicationCreateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [appId, setAppId] = useState('');
  const [availability, setAvailability] = useState<AvailabilityState>({ status: 'idle' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const trimmedName = name.trim();
  const normalizedAppId = normalizeApplicationIdInput(appId);
  const validAppId = isValidApplicationId(normalizedAppId);

  useEffect(() => {
    if (!validAppId) {
      setAvailability({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setAvailability({ status: 'checking' });
    const timer = window.setTimeout(async () => {
      const result = await resolveAvailableApplicationId({ appId: normalizedAppId });
      if (cancelled) return;
      setAvailability(result.success ? { status: 'available' } : { status: 'error', error: result.error || 'Could not check application ID.' });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedAppId, validAppId]);

  /** Validates and submits the application details. */
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmedName) {
      toast({ variant: 'destructive', title: 'Missing name', description: 'Enter an application name.' });
      return;
    }
    if (!validAppId) {
      toast({ variant: 'destructive', title: 'Invalid application ID', description: 'Use a-z and 0-9, at most one dot, and single hyphens or underscores.' });
      return;
    }
    if (availability.status !== 'available') {
      toast({ variant: 'destructive', title: 'ID not ready', description: 'Wait until the application ID is available.' });
      return;
    }

    setIsSubmitting(true);
    const result = await createManagedApplication({ name: trimmedName, appId: normalizedAppId });
    setIsSubmitting(false);
    if (!result.success || !result.appId) {
      toast({ variant: 'destructive', title: 'Create failed', description: result.error || 'Could not create the application.' });
      return;
    }

    const workingProfile = searchParams.get('workingProfile')?.trim();
    redirectInApp(router, applicationHref('/application', result.appId, workingProfile ? { workingProfile } : undefined));
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Application name" disabled={isSubmitting} autoFocus />
      </div>

      <div className="space-y-2">
        <Input
          value={appId}
          onChange={(event) => setAppId(normalizeApplicationIdInput(event.target.value))}
          placeholder="Application ID, e.g. acme.portal_v2"
          disabled={isSubmitting}
        />
        <p className="text-xs text-muted-foreground">Use lowercase letters and numbers, at most one dot, and single hyphens or underscores.</p>
        {validAppId && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {availability.status === 'available' ? (
              <><CheckCircle2 className="h-4 w-4 text-green-600" /><span className="font-medium text-green-700">Available</span><span className="rounded bg-background px-2 py-1 font-mono text-xs">{normalizedAppId}</span></>
            ) : availability.status === 'checking' ? (
              <><span className="font-medium text-muted-foreground">Checking...</span><span className="rounded bg-background px-2 py-1 font-mono text-xs">{normalizedAppId}</span></>
            ) : availability.status === 'error' ? (
              <span className="text-sm text-destructive">{availability.error}</span>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <Button variant="primary" type="solid" htmlType="submit" disabled={isSubmitting || availability.status !== 'available' || !trimmedName}>
          {isSubmitting ? 'Creating...' : 'Create Application'}
        </Button>
      </div>
    </form>
  );
}
