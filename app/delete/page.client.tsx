'use client';

import { useEffect, useState } from 'react';
import { deleteNextTemporaryAccount } from '@/services/manage/accounts/cleanup';

type CleanupState = 'deleting' | 'complete' | 'error';

/** Show the account count and delete guest accounts sequentially after page load. */
export default function TemporaryAccountCleanup({ initialRemaining }: { initialRemaining: number }) {
  const [remaining, setRemaining] = useState(initialRemaining);
  const [deleted, setDeleted] = useState(0);
  const [lastDeletedId, setLastDeletedId] = useState<string | null>(null);
  const [state, setState] = useState<CleanupState>(initialRemaining > 0 ? 'deleting' : 'complete');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state !== 'deleting') return;
    let stopped = false;

    async function deleteSequentially() {
      while (!stopped) {
        try {
          const result = await deleteNextTemporaryAccount();
          if (stopped) return;
          setRemaining(result.remaining);
          if (!result.id) {
            setState('complete');
            return;
          }
          setLastDeletedId(result.id);
          setDeleted((count) => count + 1);
        } catch (cause) {
          if (stopped) return;
          setError(cause instanceof Error ? cause.message : 'Account deletion failed.');
          setState('error');
          return;
        }
      }
    }

    void deleteSequentially();
    return () => { stopped = true; };
  }, [state]);

  return (
    <main className="mx-auto grid min-h-screen max-w-2xl content-center gap-6 px-6 py-12">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold">Temporary account cleanup</h1>
        <p className="text-muted-foreground">Guest accounts are processed one at a time. Each deletion is committed separately.</p>
      </div>
      <section aria-live="polite" className="rounded-lg border bg-card p-6 text-card-foreground">
        <p className="text-5xl font-semibold tabular-nums">{remaining.toLocaleString()}</p>
        <p className="mt-2 text-sm text-muted-foreground">temporary accounts remaining</p>
        <p className="mt-6 text-sm">Deleted in this run: {deleted.toLocaleString()}</p>
        {lastDeletedId && <p className="mt-2 break-all font-mono text-xs">Last deleted: {lastDeletedId}</p>}
        {state === 'deleting' && <p className="mt-4 animate-pulse text-sm">Deleting…</p>}
        {state === 'complete' && <p className="mt-4 text-sm">Cleanup complete.</p>}
        {state === 'error' && <p role="alert" className="mt-4 text-sm text-destructive">Stopped: {error}</p>}
      </section>
    </main>
  );
}
