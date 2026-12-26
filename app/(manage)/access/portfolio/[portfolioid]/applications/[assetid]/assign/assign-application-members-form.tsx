'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { Check } from '@/components/icons';
import { assignPortfolioApplicationToMembers } from '@/services/manage/portfolios/asset-actions';
import { cn } from '@neup/core/utils';

/** Selects portfolio members who should receive access to one application. */
export function AssignApplicationMembersForm({
  portfolioId,
  assetId,
  members,
}: {
  portfolioId: string;
  assetId: string;
  members: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /** Saves the selected member grants and returns to the application detail page. */
  function handleAssignMembers() {
    setError(null);
    startTransition(async () => {
      const result = await assignPortfolioApplicationToMembers({ portfolioId, assetId, memberIds: selectedMemberIds });
      if (result.success) {
        router.push(`/access/portfolio/${encodeURIComponent(portfolioId)}/applications/${encodeURIComponent(assetId)}`);
        router.refresh();
      } else {
        setError(result.error ?? 'Could not assign this application to the selected members.');
      }
    });
  }

  return (
    <section className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="sr-only">Choose members for application access</legend>
        <CardGroup gap={4} innerRadius={6}>
          {members.map((member) => {
            const selected = selectedMemberIds.includes(member.id);
            return (
              <CardGroupItem
                key={member.id}
                onClick={() => setSelectedMemberIds((current) => selected ? current.filter((id) => id !== member.id) : [...current, member.id])}
                ariaLabel={`${selected ? 'Remove' : 'Select'} ${member.name}`}
                className={cn('min-h-[76px] border-2 text-left transition-colors', selected ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'border-transparent', pending && 'cursor-not-allowed opacity-60')}
                title={member.name}
                description="Portfolio member"
                trailing={selected ? <Check className="h-5 w-5 text-primary" /> : undefined}
              />
            );
          })}
        </CardGroup>
      </fieldset>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div>
        <Button htmlType="button" type="solid" variant="primary" disabled={selectedMemberIds.length === 0 || pending} onClick={handleAssignMembers}>
          {pending ? 'Assigning…' : 'Assign selected members'}
        </Button>
      </div>
    </section>
  );
}
