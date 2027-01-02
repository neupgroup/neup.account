'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CardGroupItem } from '@/components/ui/card-group';
import { Loader2 } from '@/components/icons';
import { useToast } from '@neup/core/hooks/useToast';
import { addOwnAccountAsAsset } from '@/services/manage/access/access-management';

/** Adds the signed-in individual's own account as a delegatable asset. */
export function AddOwnAccountAssetButton({ accountId }: { accountId: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  const handleAddAccountAsset = () => {
    if (isPending) return;
    startTransition(async () => {
      const result = await addOwnAccountAsAsset(accountId);
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not add your account', description: result.error });
        return;
      }
      toast({ title: 'Account added as an asset', description: 'You can now assign people to manage or assist with your account.' });
      router.refresh();
    });
  };

  return (
    <CardGroupItem
      href="#"
      onClick={handleAddAccountAsset}
      iconKey="access"
      title="Add my account as an asset"
      description="Add your account so you can assign other people to manage or assist with it. The owner stays fixed."
      ariaLabel={isPending ? 'Adding your account as an asset' : 'Add my account as an asset'}
      trailing={isPending ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" /> : undefined}
      className={isPending ? 'pointer-events-none opacity-60' : 'cursor-pointer'}
    />
  );
}
