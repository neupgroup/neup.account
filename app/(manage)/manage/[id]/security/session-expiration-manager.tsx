'use client';

import { useEffect, useState, useTransition } from 'react';
import { LogOut, Loader2 } from 'lucide-react';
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
import { expireManagedAccountSessions, getManagedAccountActiveSessionCount } from '@/services/manage/security/managed-account';

// Provide a confirmed action to expire every active session for this account.
export function SessionExpirationManager({ accountId, groupPosition }: { accountId: string; groupPosition?: 'standalone' | 'first' | 'middle' | 'last' }) {
  const [isPending, startTransition] = useTransition();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [activeSessionCount, setActiveSessionCount] = useState<number | null>(null);
  const { toast } = useToast();

  const refreshSessionCount = async () => {
    const count = await getManagedAccountActiveSessionCount(accountId);
    setActiveSessionCount(count);
  };

  useEffect(() => {
    void refreshSessionCount();
  }, [accountId]);

  const handleExpireSessions = () => {
    startTransition(async () => {
      const result = await expireManagedAccountSessions(accountId);
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not expire sessions', description: result.error });
        return;
      }
      setActiveSessionCount(0);
      setIsConfirmOpen(false);
      toast({ title: 'Sessions expired', description: `${result.expiredCount} authenticated ${result.expiredCount === 1 ? 'session was' : 'sessions were'} expired.` });
    });
  };

  return (
    <>
      <CardGroup>
        <CardGroupItem
          icon={LogOut}
          title="Expire all authenticated sessions"
          description="Sign this account out on every device."
          onClick={() => setIsConfirmOpen(true)}
          className="cursor-pointer"
          groupPosition={groupPosition}
          trailing={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
        />
      </CardGroup>
      <AlertDialog open={isConfirmOpen} onOpenChange={(open) => {
        setIsConfirmOpen(open);
        if (open) void refreshSessionCount();
      }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Expire all authenticated sessions?</AlertDialogTitle>
              <AlertDialogDescription>
                {activeSessionCount === null
                  ? 'Loading active sessions…'
                  : activeSessionCount > 0
                    ? `Sign this account out on all ${activeSessionCount} active ${activeSessionCount === 1 ? 'device' : 'devices'}, including any session currently in use.`
                    : 'This account is not signed in on any devices.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleExpireSessions} disabled={isPending}>Expire sessions</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
