'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { Card, CardContent } from '@neup/components/ui/card';
import { useToast } from '@neup/core/hooks/useToast';
import { Loader2 } from '@/components/icons';
import { updatePortfolio } from '@/services/manage/portfolios/update';

/** Edits the portfolio name and refreshes the portfolio views after saving. */
export function PortfolioEditForm({ portfolioId, initialName }: { portfolioId: string; initialName: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState(initialName);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updatePortfolio({ portfolioId, name });
      if (!result.success) {
        toast({ variant: 'destructive', title: 'Could not update portfolio', description: result.error });
        return;
      }
      toast({ title: 'Portfolio updated' });
      router.push(`/access/portfolios/${encodeURIComponent(portfolioId)}`);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="grid gap-5">
          <label className="grid gap-2 text-sm font-medium" htmlFor="portfolio-name">
            Portfolio name
            <Input id="portfolio-name" name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={isPending} />
          </label>
          <div>
            <Button variant="primary" type="solid" htmlType="submit" disabled={isPending || !name.trim()} preIcon={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}>
              {isPending ? 'Saving…' : 'Save details'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
