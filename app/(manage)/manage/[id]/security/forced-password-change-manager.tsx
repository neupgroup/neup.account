'use client';

import { useState, useTransition } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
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
import { requirePasswordChangeAtNextSignIn } from '@/services/manage/security/managed-account';

// Let an administrator require a password change before the account's next session.
export function ForcedPasswordChangeManager({ accountId, groupPosition }: { accountId: string; groupPosition?: 'standalone' | 'first' | 'middle' | 'last' }) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleRequireChange = () => {
    startTransition(async () => {
      const result = await requirePasswordChangeAtNextSignIn(accountId);
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not require password change', description: result.error });
        return;
      }
      setIsConfirmOpen(false);
      toast({ title: 'Password change required', description: 'The account owner must change their password at their next sign-in.' });
    });
  };

  return (
    <>
      <CardGroup>
        <CardGroupItem
          icon={KeyRound}
          title="Require password change at next sign-in"
          description="Ask the account owner to change their password immediately when they next sign in."
          onClick={() => setIsConfirmOpen(true)}
          className="cursor-pointer"
          groupPosition={groupPosition}
          trailing={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
        />
      </CardGroup>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Require a password change at next sign-in?</AlertDialogTitle>
            <AlertDialogDescription>The account owner will need to enter their current password, choose a new password, and complete the change before a sign-in session is created.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRequireChange} disabled={isPending}>Require password change</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
