import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioAssetAccess } from '@/services/manage/portfolios/member-access';
import { PortfolioBackLink } from '../../../../portfolios/_components/portfolio-back-link';

export const metadata: Metadata = formMetadata({ title: 'Application Access' });

/** Shows an application asset that belongs to the selected portfolio. */
export default async function PortfolioApplicationPage({
  params,
}: {
  params: Promise<{ portfolioid: string; assetid: string }>;
}) {
  const [{ portfolioid, assetid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getSelectedAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();

  const asset = portfolio.assets.find((entry) => entry.id === assetid && entry.type === 'application');
  if (!asset?.childApplication) notFound();

  const application = asset.childApplication;
  const grants = await getPortfolioAssetAccess(portfolio.id, asset.id);
  const rolesByMember = new Map<string, string[]>();
  for (const grant of grants) {
    const roles = rolesByMember.get(grant.memberId) ?? [];
    roles.push(grant.roleName || grant.role.name);
    rolesByMember.set(grant.memberId, roles);
  }
  const members = portfolio.members.filter((member) => member.status === 'active');
  const callerMembership = members.find((member) => member.childAccount.id === accountId);
  const canManage = portfolio.accountId === accountId || callerMembership?.role === 'owner' || callerMembership?.role === 'manager';
  const assignedMemberIds = new Set(rolesByMember.keys());
  const assignedMembers = members.filter((member) => assignedMemberIds.has(member.id));

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolio/${encodeURIComponent(portfolio.id)}/applications`} />
      <TitleSet
        level={1}
        title="Application Access"
        subtitle={`Application access for ${application.name}.`}
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />
      <CardGroup gap={4} innerRadius={6}>
        <CardGroupItem
          leading={application.icon ? (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted/40">
              <Image src={application.icon} alt={`${application.name} application icon`} width={44} height={44} unoptimized className="h-full w-full object-cover" />
            </span>
          ) : undefined}
          title={application.name}
          description={application.description || `Application · ${asset.status}`}
          iconKey={application.icon ? undefined : 'application'}
          className="!cursor-default"
        />
      </CardGroup>
      <section className="grid gap-3" aria-label="Application members">
        <TitleSet
          level={2}
          title="Members"
          subtitle="Assign this application to portfolio members and review who already has access."
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup gap={4} innerRadius={6}>
          {canManage && (
            <CardGroupItem
              href={`/access/portfolio/${encodeURIComponent(portfolio.id)}/applications/${encodeURIComponent(asset.id)}/assign`}
              title="Assign members for this application"
              description="Choose portfolio members who should get access."
              iconKey="access"
            />
          )}
          {assignedMembers.length ? assignedMembers.map((member) => {
            const memberName = member.childAccount.brandProfile?.brandName
              || member.childAccount.displayName
              || [member.childAccount.individualProfile?.firstName, member.childAccount.individualProfile?.lastName].filter(Boolean).join(' ')
              || 'Portfolio member';
            const roles = rolesByMember.get(member.id) ?? [];
            return (
              <CardGroupItem
                key={member.id}
                title={memberName}
                description={`Has access · ${roles.join(', ')}`}
                iconKey="access"
                href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members/${encodeURIComponent(member.id)}`}
              />
            );
          }) : <CardGroupItem title="No members assigned" description="Members assigned to this application will appear here." />}
        </CardGroup>
      </section>
    </main>
  );
}

/** Shows the application detail layout while portfolio data loads. */
export function PortfolioApplicationPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio application">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-5 w-80 max-w-full rounded bg-muted/60" />
      </div>
      <div className="h-20 rounded-xl border bg-muted/40" />
      <div className="grid gap-3">
        <div className="grid gap-2"><div className="h-7 w-28 rounded bg-muted" /><div className="h-5 w-80 max-w-full rounded bg-muted/60" /></div>
        <div className="h-20 rounded-xl border bg-muted/40" />
      </div>
    </main>
  );
}
