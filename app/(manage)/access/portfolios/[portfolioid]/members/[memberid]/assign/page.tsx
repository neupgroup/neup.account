import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getUnassignedAssetsFromPortfolio } from '@/services/manage/portfolio-assets';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { PortfolioBackLink } from '../../../../_components/portfolio-back-link';
import { AssignMemberAssetsForm, AssignMemberAssetsFormSkeleton } from './assign-member-assets-form';

export const metadata: Metadata = formMetadata({ title: 'Assign Portfolio Assets' });

/** Renders the asset assignment form for an active portfolio member. */
export default async function AssignMemberAssetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ portfolioid: string; memberid: string }>;
  searchParams: Promise<{ assetid?: string }>;
}) {
  const [{ portfolioid, memberid }, { assetid }, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const member = portfolio.members.find((entry) => entry.id === memberid && entry.status === 'active');
  if (!member) notFound();

  const assets = await getUnassignedAssetsFromPortfolio(portfolio.id, member.childAccount.id);
  const assetOptions = assets
    .map((asset) => {
      if (asset.type === 'account' && asset.childAccount) {
        const account = asset.childAccount;
        return {
          id: asset.id,
          name: account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account',
          type: 'Account',
          logo: resolveDisplayImage({
            displayImage: account.displayImage,
            accountType: account.accountType,
            gender: extractGenderFromDetails({
              accountDetails: account.details,
              individualDetails: account.individualProfile?.details,
            }),
          }),
        };
      }
      if (asset.type === 'application' && asset.childApplication) {
        return { id: asset.id, name: asset.childApplication.name, type: 'Application', logo: asset.childApplication.icon ?? null };
      }
      if (asset.type === 'connection' && asset.childConnection) {
        return {
          id: asset.id,
          name: `${asset.childConnection.application.name} · ${asset.childConnection.account.displayName || 'Account'}`,
          type: 'Connection',
          logo: asset.childConnection.application.icon ?? null,
        };
      }
      return { id: asset.id, name: 'Portfolio asset', type: asset.type, logo: null };
    });
  const memberName = member.childAccount.brandProfile?.brandName || member.childAccount.displayName || [member.childAccount.individualProfile?.firstName, member.childAccount.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members/${encodeURIComponent(member.id)}`} />
      <TitleSet level={1} title={`Assign assets to ${memberName}`} subtitle="Grant this member access to assets in the portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      {assetOptions.length === 0 ? (
        <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          There are no unassigned active assets in this portfolio.
        </div>
      ) : <AssignMemberAssetsForm portfolioId={portfolio.id} memberId={member.id} assets={assetOptions} initialSelectedAssetIds={assetid ? [assetid] : []} />}
    </main>
  );
}

/** Shows the member asset assignment form while portfolio access loads. */
export function AssignMemberAssetsPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading asset assignment">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2"><div className="h-8 w-72 rounded bg-muted" /><div className="h-5 w-80 max-w-full rounded bg-muted/60" /></div>
      <AssignMemberAssetsFormSkeleton />
    </main>
  );
}
