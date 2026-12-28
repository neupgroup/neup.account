import { Card, CardContent } from '@neup/components/ui/card';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { getDirectAccountAssets } from '@/services/manage/account-assets';
import { formatAccountType } from '@/lib/format-account-type';
import { AddOwnAccountAssetButton } from './add-own-account-asset-button';

type DirectAccountAsset = Awaited<ReturnType<typeof getDirectAccountAssets>>[number];
export type AccountAssetListItem = Pick<DirectAccountAsset, 'id' | 'status' | 'childAccount'>;

/** Renders accounts attached directly to the selected account. */
export function AccountAssetsList({
  assets,
  hrefForAsset,
  emptyTitle = 'No account assets',
  emptyDescription = 'Accounts attached directly to this account will appear here.',
  addOwnAccountId,
}: {
  assets: AccountAssetListItem[];
  hrefForAsset: (assetId: string) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  addOwnAccountId?: string;
}) {
  return assets.length || addOwnAccountId ? (
    <CardGroup>
      {addOwnAccountId && <AddOwnAccountAssetButton accountId={addOwnAccountId} />}
      {assets.map((asset) => {
        const account = asset.childAccount;
        if (!account) return null;
        const name = account.brandProfile?.brandName || account.displayName ||
          [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') ||
          'Account';
        const displayName = account.displayName || name;
        const profileImage = resolveDisplayImage({
          displayImage: account.displayImage,
          accountType: account.accountType,
          gender: extractGenderFromDetails({
            accountDetails: account.details,
            individualDetails: account.individualProfile?.details,
          }),
        });

        return (
          <CardGroupItem
            key={asset.id}
            href={hrefForAsset(asset.id)}
            leading={(
              <LetterDisplayImage
                src={profileImage.includes('/_plain_') ? null : profileImage}
                displayName={displayName}
                alt={displayName}
                className="h-11 w-11 shrink-0 rounded-full"
              />
            )}
            title={name}
            description={asset.status === 'active' ? formatAccountType(account.accountType) : `${formatAccountType(account.accountType)} · ${asset.status}`}
          />
        );
      })}
      {assets.length === 0 && <CardGroupItem title={emptyTitle} description={emptyDescription} />}
    </CardGroup>
  ) : (
    <Card>
      <CardContent className="px-4 py-12 text-center">
        <p className="text-sm font-medium">{emptyTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">{emptyDescription}</p>
      </CardContent>
    </Card>
  );
}

/** Shows the account asset skeleton while the route loads. */
export function AccountAssetsListSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading account assets">
      <div className="grid gap-2">
        <div className="h-8 w-72 rounded bg-muted" />
        <div className="h-5 w-full max-w-xl rounded bg-muted/60" />
      </div>
      <CardGroupSkeleton count={3} />
    </main>
  );
}
