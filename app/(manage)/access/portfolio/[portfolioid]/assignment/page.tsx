import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { ChevronRight } from '@/components/icons';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioMemberAccess } from '@/services/manage/portfolios/member-access';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { PortfolioBackLink } from '../../../portfolios/_components/portfolio-back-link';
import { RemoveMemberButton } from '../../../_components/remove-member-button';
import { removePortfolioAssetAccessForMember } from '@/services/manage/portfolios/asset-actions';

export const metadata: Metadata = formMetadata({ title: 'Access Assignment' });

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
  const callerMembership = portfolio.members.find((entry) => entry.childAccount.id === accountId && entry.status === 'active');
  const canManage = portfolio.accountId === accountId || callerMembership?.role === 'owner' || callerMembership?.role === 'manager';
  const memberImage = resolveDisplayImage({
    displayImage: member.childAccount.displayImage,
    accountType: member.childAccount.accountType,
    gender: extractGenderFromDetails({
      accountDetails: member.childAccount.details,
      individualDetails: member.childAccount.individualProfile?.details,
    }),
  });
  const assetImage = firstGrant.assetAccount
    ? resolveDisplayImage({
        displayImage: firstGrant.assetAccount.displayImage,
        accountType: firstGrant.assetAccount.accountType,
        gender: extractGenderFromDetails({
          accountDetails: firstGrant.assetAccount.details,
          individualDetails: firstGrant.assetAccount.individualProfile?.details,
        }),
      })
    : firstGrant.assetApplication?.icon || (firstGrant.assetConnection
      ? resolveDisplayImage({
          displayImage: firstGrant.assetConnection.displayImage,
          accountType: firstGrant.assetConnection.accountType,
          gender: extractGenderFromDetails({ accountDetails: firstGrant.assetConnection.details }),
        })
      : null);
  const applicationIcon = firstGrant.assetApplication?.icon || null;
  const assetIconKey = firstGrant.assetApplication ? 'application' : firstGrant.assetAccount ? 'building' : 'access';

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members/${encodeURIComponent(member.id)}`} />
      <TitleSet level={1} title="Access Assignment" subtitle="Review the member, asset, and roles in this assignment." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />
      <section className="grid gap-3" aria-label="Member">
        <TitleSet level={2} title="Member" titleClassName="text-lg leading-7" />
        <CardGroup gap={4} innerRadius={6}>
          <CardGroupItem
            className="!cursor-default"
            leading={<LetterDisplayImage src={memberImage.includes('/_plain_') ? null : memberImage} displayName={memberName} alt={memberName} className="h-11 w-11 shrink-0 rounded-full" />}
            title={memberName}
            description={`${portfolio.name} · ${member.role} · ${member.status}`}
          />
          {canManage && (
            <CardGroupItem children={(
              <RemoveMemberButton
                label="Remove from this asset"
                confirmTitle="Remove this member from the asset?"
                confirmDescription={`${memberName} will lose all roles and access grants for ${assetName}. Their portfolio membership and access to other assets will remain.`}
                action={removePortfolioAssetAccessForMember.bind(null, portfolio.id, member.id, assetId)}
                redirectTo={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members/${encodeURIComponent(member.id)}`}
                variant="outline"
                triggerContent={(
                  <div className="flex w-full items-center justify-between gap-4 text-left text-card-foreground">
                    <span className="min-w-0">
                      <span className="block font-medium">Remove from this asset</span>
                      <span className="mt-1 block text-sm text-muted-foreground">Remove this member’s roles and access to {assetName}.</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </div>
                )}
              />
            )} />
          )}
        </CardGroup>
      </section>
      <section className="grid gap-3" aria-label="Asset">
        <TitleSet level={2} title="Asset" titleClassName="text-lg leading-7" />
        <CardGroup gap={4} innerRadius={6}>
          <CardGroupItem
            className="!cursor-default"
            iconKey={assetImage ? undefined : assetIconKey}
            leading={applicationIcon ? (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted/40">
                <Image src={applicationIcon} alt={`${assetName} app icon`} width={44} height={44} unoptimized className="h-full w-full object-cover" />
              </span>
            ) : assetImage ? (
              <LetterDisplayImage src={assetImage.includes('/_plain_') ? null : assetImage} displayName={assetName} alt={assetName} className="h-11 w-11 shrink-0 rounded-full" />
            ) : undefined}
            title={assetName}
            description={assetType}
          />
        </CardGroup>
      </section>
      <section className="grid gap-3" aria-label="Roles">
        <TitleSet level={2} title="Roles" titleClassName="text-lg leading-7" />
        <CardGroup gap={4} innerRadius={6}>
          {canManage && (
            <CardGroupItem
              href={`/access/assign?portfolio=${encodeURIComponent(portfolio.id)}&account=${encodeURIComponent(member.childAccount.id)}`}
              title="Update roles of this member"
              description={`Manage roles assigned to ${memberName} in this portfolio.`}
              iconKey="roles"
            />
          )}
          {grants.map((grant) => (
            <CardGroupItem
              key={grant.id}
              className="!cursor-default"
              title={grant.roleName || grant.role.name}
              description={`Assigned to ${memberName} for this ${assetType.toLowerCase()}`}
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
