'use client';

import { useState, useTransition } from 'react';
import { Loader2, ShieldOff } from 'lucide-react';
import { useToast } from '@neup/core/hooks/useToast';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@neup/components/ui/alert-dialog';
import { disableManagedAccountAuthenticator } from '@/services/manage/security/managed-account';

// Provide a confirmed administrator action to disable the account owner's authenticator.
export function AuthenticatorManager({ accountId, enabled, groupPosition }: {
  accountId: string;
  enabled: boolean;
  groupPosition?: 'standalone' | 'first' | 'middle' | 'last';
}) {
  const [isEnabled, setIsEnabled] = useState(enabled);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleDisable = () => {
    startTransition(async () => {
      const result = await disableManagedAccountAuthenticator(accountId);
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not disable authenticator', description: result.error });
        return;
      }
      setIsEnabled(false);
      setIsConfirmOpen(false);
      toast({ title: 'Authenticator disabled', description: 'Authenticator sign-in has been removed for this account.' });
    });
  };

  return (
    <>
      <CardGroup>
        <CardGroupItem
          icon={ShieldOff}
          title="Disable authenticator"
          description={isEnabled
            ? 'Remove authenticator-based two-factor sign-in for this account.'
            : 'No authenticator app is enabled for this account.'}
          onClick={isEnabled ? () => setIsConfirmOpen(true) : undefined}
          className={isEnabled ? 'cursor-pointer' : undefined}
          groupPosition={groupPosition}
          trailing={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
        />
      </CardGroup>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable this account’s authenticator?</AlertDialogTitle>
            <AlertDialogDescription>This removes authenticator-based two-factor sign-in from the account. The account owner can configure it again later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDisable} disabled={isPending}>Disable authenticator</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
