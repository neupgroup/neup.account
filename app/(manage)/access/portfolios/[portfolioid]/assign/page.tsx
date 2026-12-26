import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { AssignPortfolioAccountForm, AssignPortfolioAccountFormSkeleton } from './assign-portfolio-account-form';
import { PortfolioBackLink } from '../../_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Assign Portfolio Account' });

type PageProps = {
  params: Promise<{ portfolioid: string }>;
  searchParams: Promise<{ assetAccount?: string; memberAccount?: string }>;
};

/** Assigns an existing portfolio account to an active portfolio member. */
export default async function AssignPortfolioAccountPage({ params, searchParams }: PageProps) {
  const [{ portfolioid }, query, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId || !query.assetAccount) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const actor = portfolio.members.find((member) => member.childAccount.id === accountId && member.status === 'active');
  const directOwner = portfolio.accountId === accountId;
  const role = directOwner ? 'owner' : actor?.role;
  if (!role || !['owner', 'manager'].includes(role)) notFound();
  if (query.memberAccount && (role !== 'owner' || query.memberAccount !== accountId)) notFound();

  const asset = portfolio.assets.find((entry) => entry.type === 'account' && entry.childAccount?.id === query.assetAccount);
  if (!asset?.childAccount) notFound();
  const nameFor = (member: (typeof portfolio.members)[number]) => member.childAccount.brandProfile?.brandName || member.childAccount.displayName || [member.childAccount.individualProfile?.firstName, member.childAccount.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const members = portfolio.members.filter((member) => member.status === 'active').map((member) => ({ accountId: member.childAccount.id, name: nameFor(member), role: member.role }));
  const selectedName = asset.childAccount.brandProfile?.brandName || asset.childAccount.displayName || 'Account';

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/accounts/${encodeURIComponent(query.assetAccount)}`} />
      <TitleSet level={1} title="Assign account" subtitle={`Choose a portfolio member and role for ${selectedName}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <AssignPortfolioAccountForm
        portfolioId={portfolio.id}
        assetAccountId={query.assetAccount}
        members={members}
        allowedRoles={role === 'owner' ? ['member', 'manager', 'owner'] : ['member']}
        initialMemberAccountId={query.memberAccount}
      />
    </main>
  );
}

/** Shows the assignment form layout while portfolio data loads. */
export function AssignPortfolioAccountPageSkeleton() {
  return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><div className="h-8 w-56 rounded bg-muted" /><AssignPortfolioAccountFormSkeleton /></main>;
}
