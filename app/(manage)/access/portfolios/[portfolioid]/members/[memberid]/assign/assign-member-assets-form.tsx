'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { assignPortfolioAssetsToMember } from '@/services/manage/portfolios/asset-actions';

type AssetOption = { id: string; name: string; type: string };

/** Selects portfolio assets and grants them to the requested portfolio member. */
export function AssignMemberAssetsForm({
  portfolioId,
  memberId,
  assets,
}: {
  portfolioId: string;
  memberId: string;
  assets: AssetOption[];
}) {
  const router = useRouter();
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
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
    <section className="grid gap-4 rounded-xl border bg-card p-4">
      <fieldset className="grid gap-2">
        <legend className="sr-only">Choose portfolio assets to assign</legend>
        {assets.map((asset) => (
          <label key={asset.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={selectedAssetIds.includes(asset.id)}
              onChange={(event) => setSelectedAssetIds((current) => event.target.checked ? [...current, asset.id] : current.filter((id) => id !== asset.id))}
              disabled={pending}
            />
            <span>{asset.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">{asset.type}</span>
          </label>
        ))}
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
