'use client';

import type { ReactNode, KeyboardEvent } from 'react';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@neup/components/ui/alert-dialog';
import { Loader2 } from '@/components/icons';
import { redirectInApp } from '@neup/core/helpers/link/navigation';

type Props = {
  label: string;
  confirmTitle: string;
  confirmDescription: string;
  /** Must be a bound server action (created with .bind()) — serializable by Next.js. */
  action: () => Promise<{ success: boolean; error?: string }>;
  redirectTo: string;
  variant?: 'destructive' | 'outline';
  blockedMessage?: string;
  triggerContent?: ReactNode;
};

export function RemoveMemberButton({
  label,
  confirmTitle,
  confirmDescription,
  action,
  redirectTo,
  variant = 'destructive',
  blockedMessage,
  triggerContent,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        redirectInApp(router, redirectTo);
      } else {
        setError(result.error ?? 'Something went wrong.');
      }
    });
  }

  return (
    <div className={triggerContent ? 'w-full' : 'flex flex-col gap-1'}>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          {triggerContent ? (
            <div
              role="button"
              tabIndex={isPending ? -1 : 0}
              aria-label={label}
              aria-disabled={isPending}
              onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                if (!isPending && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                  event.currentTarget.click();
                }
              }}
              className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {triggerContent}
            </div>
          ) : (
            <Button
              type={variant === 'outline' ? 'outlined' : 'solid'} variant={variant === 'destructive' ? 'danger' : 'primary'}
              size="sm"
              disabled={isPending}
             htmlType="button" preIcon={isPending && (<Loader2 className="h-4 w-4 animate-spin " />)}>
              {label}
            </Button>
          )}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{blockedMessage ?? confirmDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {blockedMessage ? (
              <AlertDialogCancel>Close</AlertDialogCancel>
            ) : (
              <>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleConfirm}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Confirm
                </AlertDialogAction>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
