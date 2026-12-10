"use client";

import { FormEvent, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@neup/core/hooks/useToast';
import { Card, CardContent } from '@neup/components/ui/card';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { Textarea } from '@neup/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@neup/components/ui/dialog';
import { Plus, Loader2 } from '@/components/icons';
import { createAssetGroup } from '@/services/manage/access/assets';
import { redirectInApp } from '@neup/core/helpers/link/navigation';

export function CreateAssetGroupCard({ variant = 'card' }: { variant?: 'card' | 'row' }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    startTransition(async () => {
      const result = await createAssetGroup({ name, details });

      if (!result.success || !result.id) {
        toast({
          variant: 'destructive',
          title: 'Create failed',
          description: result.error || 'Failed to create asset group.',
        });
        return;
      }

      setOpen(false);
      setName('');
      setDetails('');
      redirectInApp(router, `/access?portfolio=${result.id}`);
      router.refresh();
    });
  };

  const trigger =
    variant === 'row' ? (
      <button
        type="button"
        className="flex w-full items-center gap-4 py-4 px-4 hover:bg-muted/50 transition-colors text-left"
      >
        <Plus className="h-5 w-5 text-muted-foreground flex-shrink-0" />
        <div className="flex-grow min-w-0">
          <p className="font-medium text-foreground">Create a portfolio</p>
          <p className="text-sm text-muted-foreground">Group assets and manage role-based access.</p>
        </div>
        <Plus className="h-5 w-5 text-muted-foreground flex-shrink-0" />
      </button>
    ) : (
      <button type="button" className="w-full text-left">
        <Card className="transition-colors hover:bg-muted/30">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                <Plus className="h-5 w-5 text-muted-foreground" />
              </span>
              <div>
                <p className="font-medium">Add Asset Group</p>
                <p className="text-sm text-muted-foreground">Create a new assets group for access and role management.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </button>
    );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Portfolio</DialogTitle>
          <DialogDescription>
            Create a portfolio, then add members and assets for structured access management.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid gap-4">
          <Input
            placeholder="Portfolio name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            disabled={isPending}
          />
          <Textarea
            placeholder="Description (optional)"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            disabled={isPending}
          />

          <DialogFooter>
            <Button variant="primary" type="solid" htmlType="submit" disabled={isPending} preIcon={isPending ? (<Loader2 className="h-4 w-4 animate-spin" />) : (null)}>
              {isPending ? (null) : ('Create Portfolio')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
