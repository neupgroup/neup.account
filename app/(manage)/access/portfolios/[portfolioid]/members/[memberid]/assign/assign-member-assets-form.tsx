'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { Check } from '@/components/icons';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { assignPortfolioAssetsToMember } from '@/services/manage/portfolios/asset-actions';
import { cn } from '@neup/core/utils';

type AssetOption = { id: string; name: string; type: string; logo: string | null };

/** Selects portfolio assets and grants them to the requested portfolio member. */
export function AssignMemberAssetsForm({
  portfolioId,
  memberId,
  assets,
  initialSelectedAssetIds = [],
}: {
  portfolioId: string;
  memberId: string;
  assets: AssetOption[];
  initialSelectedAssetIds?: string[];
}) {
  const router = useRouter();
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(() => initialSelectedAssetIds.filter((id) => assets.some((asset) => asset.id === id)));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /** Saves the selected asset grants and returns to the member details page. */
  function handleAssignAssets() {
    setError(null);
    startTransition(async () => {
      const result = await assignPortfolioAssetsToMember({ portfolioId, memberId, assetIds: selectedAssetIds });
      if (result.success) {
        router.push(`/access/portfolios/${encodeURIComponent(portfolioId)}/members/${encodeURIComponent(memberId)}`);
        router.refresh();
      } else {
        setError(result.error ?? 'Could not assign the selected assets.');
      }
    });
  }

  return (
    <section className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="sr-only">Choose portfolio assets to assign</legend>
        <CardGroup gap={4} innerRadius={6}>
          {assets.map((asset) => {
            const selected = selectedAssetIds.includes(asset.id);
            return (
              <CardGroupItem
                key={asset.id}
                onClick={() => setSelectedAssetIds((current) => selected ? current.filter((id) => id !== asset.id) : [...current, asset.id])}
                ariaLabel={`${selected ? 'Remove' : 'Select'} ${asset.name}`}
                className={cn(
                  'min-h-[76px] border-2 text-left transition-colors',
                  selected
                    ? 'border-primary bg-primary/5 dark:bg-primary/10'
                    : 'border-transparent',
                  pending && 'cursor-not-allowed opacity-60',
                )}
                leading={(
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                    <LetterDisplayImage
                      src={asset.logo?.includes('/_plain_') ? null : asset.logo}
                      displayName={asset.name}
                      alt={asset.name}
                      className={cn('h-11 w-11 rounded-full transition-opacity', selected && 'opacity-35')}
                    />
                    {selected && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-primary/75 text-primary-foreground">
                        <Check className="h-5 w-5" />
                      </span>
                    )}
                  </span>
                )}
                title={asset.name}
                description={asset.type}
              />
            );
          })}
        </CardGroup>
      </fieldset>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div>
        <Button htmlType="button" type="solid" variant="primary" disabled={selectedAssetIds.length === 0 || pending} onClick={handleAssignAssets}>
          {pending ? 'Assigning…' : 'Assign selected assets'}
        </Button>
      </div>
    </section>
  );
}

/** Shows the asset selection form while it loads. */
export function AssignMemberAssetsFormSkeleton() {
  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4" aria-hidden="true">
      <div className="h-10 rounded-lg bg-muted/60" />
      <div className="h-10 rounded-lg bg-muted/60" />
      <div className="h-10 rounded-lg bg-muted/60" />
      <div className="h-9 w-40 rounded bg-muted" />
    </div>
  );
}
