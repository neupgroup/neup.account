import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { BackButton } from '@neup/components/elements/backButton';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioAssetAccess } from '@/services/manage/portfolios/member-access';
import { AssignApplicationMembersForm } from './assign-application-members-form';

export const metadata: Metadata = formMetadata({ title: 'Assign Application Members' });
type PageProps = { params: Promise<{ assetid: string }>; searchParams: Promise<{ portfolio?: string }> };

/** Lets a portfolio manager grant an application to active portfolio members. */
export default async function AssignApplicationMembersPage({ params, searchParams }: PageProps) {
  const [{ assetid }, { portfolio: portfolioId }, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId || !portfolioId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioId);
  if (!portfolio) notFound();
  const asset = portfolio.assets.find((entry) => entry.id === assetid && entry.type === 'application');
  if (!asset?.childApplication) notFound();
  const caller = portfolio.members.find((member) => member.childAccount.id === accountId && member.status === 'active');
  if (portfolio.accountId !== accountId && caller?.role !== 'owner' && caller?.role !== 'manager') notFound();
  const grants = await getPortfolioAssetAccess(portfolio.id, asset.id);
  const assigned = new Set(grants.map((grant) => grant.memberId));
  const members = portfolio.members.filter((member) => member.status === 'active' && !assigned.has(member.id)).map((member) => ({ id: member.id, name: member.childAccount.brandProfile?.brandName || member.childAccount.displayName || 'Portfolio member' }));
  return <main className="grid gap-6"><BackButton backsTo={`/access/applications/${encodeURIComponent(asset.id)}?portfolio=${encodeURIComponent(portfolio.id)}`} /><TitleSet level={1} title={`Assign ${asset.childApplication.name}`} subtitle="Choose portfolio members to grant access to this application." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />{members.length ? <AssignApplicationMembersForm portfolioId={portfolio.id} assetId={asset.id} members={members} /> : <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">All active portfolio members already have access to this application.</div>}</main>;
}
/** Shows the application assignment layout while portfolio data loads. */
export function AssignApplicationMembersPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-8 w-72 rounded bg-muted" /><div className="h-32 rounded-xl bg-muted/60" /></main>; }
