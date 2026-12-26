import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioMemberAccess } from '@/services/manage/portfolios/member-access';
import { PortfolioBackLink } from '../../../portfolios/_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Assigned Asset Roles' });

/** Shows every active portfolio role assigned to one member for one asset. */
export default async function PortfolioAssetAssignmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ portfolioid: string }>;
  searchParams: Promise<{ member_id?: string; asset_id?: string }>;
}) {
  const [{ portfolioid }, { member_id: memberId, asset_id: assetId }, accountId] = await Promise.all([
    params,
    searchParams,
    getPersonalAccountId(),
  ]);
  if (!accountId || !memberId || !assetId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const member = portfolio.members.find((entry) => entry.id === memberId);
  if (!member) notFound();

  const grants = await getPortfolioMemberAccess(portfolio.id, member.id, assetId);
  if (grants.length === 0) notFound();
  const firstGrant = grants[0];
  const assetName = firstGrant.assetAccount?.brandProfile?.brandName
    || firstGrant.assetAccount?.displayName
    || [firstGrant.assetAccount?.individualProfile?.firstName, firstGrant.assetAccount?.individualProfile?.lastName].filter(Boolean).join(' ')
    || firstGrant.assetApplication?.name
    || firstGrant.assetConnection?.displayName
    || 'Portfolio asset';
  const assetType = firstGrant.assetAccount ? 'Account' : firstGrant.assetConnection ? 'Connection' : firstGrant.assetApplication ? 'Application' : 'Asset';
  const memberName = member.childAccount.brandProfile?.brandName
    || member.childAccount.displayName
    || [member.childAccount.individualProfile?.firstName, member.childAccount.individualProfile?.lastName].filter(Boolean).join(' ')
    || 'Member';

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members/${encodeURIComponent(member.id)}`} />
      <TitleSet
        level={1}
        title={`${assetName} · Roles`}
        subtitle={`${assetType} access granted to ${memberName}.`}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <section className="grid gap-3" aria-label="Assigned roles">
        <TitleSet level={2} title="Assigned roles" titleClassName="text-lg leading-7" />
        <CardGroup gap={4} innerRadius={6}>
          {grants.map((grant) => (
            <CardGroupItem
              key={grant.id}
              className="!cursor-default"
              title={grant.roleName || grant.role.name}
              description={`${assetType} role for ${memberName}`}
              iconKey="roles"
            />
          ))}
        </CardGroup>
      </section>
    </main>
  );
}

/** Shows grouped role cards while the assignment details load. */
export function PortfolioAssetAssignmentPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading assigned asset roles">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2"><div className="h-8 w-72 rounded bg-muted" /><div className="h-5 w-80 max-w-full rounded bg-muted/60" /></div>
      <div className="grid gap-3"><div className="h-7 w-40 rounded bg-muted" /><div className="h-20 rounded-xl bg-muted/60" /></div>
    </main>
  );
}
