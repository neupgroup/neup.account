import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { BackButton } from '@neup/components/elements/backButton';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getUnassignedAssetsFromPortfolio } from '@/services/manage/portfolio-assets';
import { AssignMemberAssetsForm, AssignMemberAssetsFormSkeleton } from './assign-member-assets-form';

export const metadata: Metadata = formMetadata({ title: 'Assign Portfolio Assets' });
type PageProps = { params: Promise<{ memberid: string }>; searchParams: Promise<{ portfolio?: string; assetid?: string }> };

/** Renders the asset assignment form for a portfolio member. */
export default async function AssignMemberAssetsPage({ params, searchParams }: PageProps) {
  const [{ memberid }, { portfolio: portfolioId, assetid }, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId || !portfolioId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioId);
  if (!portfolio) notFound();
  const member = portfolio.members.find((entry) => entry.id === memberid && entry.status === 'active');
  if (!member) notFound();
  const assets = await getUnassignedAssetsFromPortfolio(portfolio.id, member.childAccount.id);
  const options = assets.map((asset) => {
    if (asset.type === 'account' && asset.childAccount) {
      const account = asset.childAccount;
      return { id: asset.id, name: account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account', type: 'Account', logo: null };
    }
    if (asset.type === 'application' && asset.childApplication) return { id: asset.id, name: asset.childApplication.name, type: 'Application', logo: null };
    if (asset.type === 'connection' && asset.childConnection) return { id: asset.id, name: `${asset.childConnection.application.name} · ${asset.childConnection.account.displayName || 'Account'}`, type: 'Connection', logo: null };
    return { id: asset.id, name: 'Portfolio asset', type: asset.type, logo: null };
  });
  const name = member.childAccount.brandProfile?.brandName || member.childAccount.displayName || 'Account';
  return <main className="grid gap-6"><BackButton backsTo={`/access/team/${encodeURIComponent(member.id)}?portfolio=${encodeURIComponent(portfolio.id)}`} /><TitleSet level={1} title={`Assign assets to ${name}`} subtitle="Grant this member access to assets in the portfolio." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />{options.length ? <AssignMemberAssetsForm portfolioId={portfolio.id} memberId={member.id} assets={options} initialSelectedAssetIds={assetid ? [assetid] : []} /> : <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">There are no unassigned active assets in this portfolio.</div>}</main>;
}
/** Shows the member asset assignment form while portfolio access loads. */
export function AssignMemberAssetsPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><AssignMemberAssetsFormSkeleton /></main>; }
