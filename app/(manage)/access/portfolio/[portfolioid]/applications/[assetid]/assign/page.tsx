import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioAssetAccess } from '@/services/manage/portfolios/member-access';
import { PortfolioBackLink } from '../../../../../portfolios/_components/portfolio-back-link';
import { AssignApplicationMembersForm } from './assign-application-members-form';

export const metadata: Metadata = formMetadata({ title: 'Assign Application Members' });

/** Lets a portfolio owner or manager assign one application to multiple active members. */
export default async function AssignApplicationMembersPage({
  params,
}: {
  params: Promise<{ portfolioid: string; assetid: string }>;
}) {
  const [{ portfolioid, assetid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const asset = portfolio.assets.find((entry) => entry.id === assetid && entry.type === 'application');
  if (!asset?.childApplication) notFound();

  const callerMembership = portfolio.members.find((member) => member.childAccount.id === accountId && member.status === 'active');
  const canManage = portfolio.accountId === accountId || callerMembership?.role === 'owner' || callerMembership?.role === 'manager';
  if (!canManage) notFound();

  const grants = await getPortfolioAssetAccess(portfolio.id, asset.id);
  const assignedMemberIds = new Set(grants.map((grant) => grant.memberId));
  const members = portfolio.members
    .filter((member) => member.status === 'active' && !assignedMemberIds.has(member.id))
    .map((member) => ({
      id: member.id,
      name: member.childAccount.brandProfile?.brandName
        || member.childAccount.displayName
        || [member.childAccount.individualProfile?.firstName, member.childAccount.individualProfile?.lastName].filter(Boolean).join(' ')
        || 'Portfolio member',
    }));

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolio/${encodeURIComponent(portfolio.id)}/applications/${encodeURIComponent(asset.id)}`} />
      <TitleSet
        level={1}
        title={`Assign ${asset.childApplication.name}`}
        subtitle="Choose portfolio members to grant access to this application."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      {members.length ? (
        <AssignApplicationMembersForm portfolioId={portfolio.id} assetId={asset.id} members={members} />
      ) : (
        <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          All active portfolio members already have access to this application.
        </div>
      )}
    </main>
  );
}

/** Shows the application member assignment layout while portfolio data loads. */
export function AssignApplicationMembersPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading application assignment">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2"><div className="h-8 w-72 rounded bg-muted" /><div className="h-5 w-80 max-w-full rounded bg-muted/60" /></div>
      <div className="grid gap-4 rounded-xl border bg-card p-4"><div className="h-16 rounded-lg bg-muted/60" /><div className="h-16 rounded-lg bg-muted/60" /><div className="h-9 w-40 rounded bg-muted" /></div>
    </main>
  );
}
