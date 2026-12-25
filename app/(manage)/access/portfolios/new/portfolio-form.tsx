'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { Card, CardContent } from '@neup/components/ui/card';
import { useToast } from '@neup/core/hooks/useToast';
import { Loader2 } from '@/components/icons';
import { createPortfolio } from '@/services/manage/portfolios/create';

/** Collects a portfolio name and submits its creation to the server action. */
export function PortfolioForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createPortfolio({ name });
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not create portfolio', description: result.error });
        return;
      }
      router.push(`/access/portfolios/${encodeURIComponent(result.id)}`);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="grid gap-5">
          <label className="grid gap-2 text-sm font-medium" htmlFor="portfolio-name">
            Portfolio name
            <Input
              id="portfolio-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="For example, Acme Group"
              maxLength={120}
              required
              autoComplete="off"
              disabled={isPending}
            />
          </label>
          <p className="text-sm text-muted-foreground">You will be added as the portfolio owner.</p>
          <div>
            <Button variant="primary" type="solid" htmlType="submit" disabled={isPending || !name.trim()} preIcon={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}>
              {isPending ? 'Creating…' : 'Create portfolio'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
