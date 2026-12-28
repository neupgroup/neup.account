'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { useToast } from '@neup/core/hooks/useToast';
import { leaveJoinedGroup } from '@/services/manage/groups';
import { LogOut, Loader2 } from '@/components/icons';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@neup/components/ui/alert-dialog';

/** Confirms and performs the current member's self-removal from a group. */
export function LeaveGroupButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  function handleLeave() {
    startTransition(async () => {
      const result = await leaveJoinedGroup(groupId);
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not leave group', description: result.error });
        return;
      }
      toast({ title: 'You left the group.' });
      router.push('/access/groups');
      router.refresh();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="solid" variant="danger" htmlType="button" preIcon={<LogOut className="h-4 w-4" />}>Leave group</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave {groupName}?</AlertDialogTitle>
          <AlertDialogDescription>You will lose access to this group and its shared resources.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); handleLeave(); }} disabled={pending} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Leave group
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
