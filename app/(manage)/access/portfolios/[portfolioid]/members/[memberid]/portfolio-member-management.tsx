'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { Button } from '@neup/components/ui/button';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { ChevronDown, ChevronRight } from '@/components/icons';
import { Separator } from '@neup/components/ui/separator';
import { cn } from '@neup/core/utils';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { RemoveMemberButton } from '../../../../_components/remove-member-button';
import {
  removePortfolioMemberFromPortfolio,
  updatePortfolioMemberRole,
} from '@/services/manage/portfolios/asset-actions';

type PortfolioRole = 'owner' | 'manager' | 'member';
type AssignedAsset = {
  id: string;
  assetId: string;
  category: 'account' | 'connection' | 'application';
  title: string;
  description: string;
  iconKey: 'building' | 'application' | 'access';
  profileImage?: { src: string; displayName: string };
};

/** Renders the permitted asset assignment, role, and removal controls for a portfolio member. */
export function PortfolioMemberManagement({
  portfolioId,
  memberId,
  memberName,
  memberRole,
  callerRole,
  activeOwnerCount,
  assignedAssets,
}: {
  portfolioId: string;
  memberId: string;
  memberName: string;
  memberRole: PortfolioRole;
  callerRole: PortfolioRole | null;
  activeOwnerCount: number;
  assignedAssets: AssignedAsset[];
}) {
  const router = useRouter();
  const [role, setRole] = useState<PortfolioRole>(memberRole);
  const [error, setError] = useState<string | null>(null);
  const [rolePending, startRoleTransition] = useTransition();
  const canManage = callerRole === 'owner' || callerRole === 'manager';
  const canEditRole = canManage && !(callerRole === 'manager' && memberRole === 'owner');
  const canRemoveMember = callerRole === 'owner'
    ? memberRole !== 'owner' || activeOwnerCount > 1
    : callerRole === 'manager' && memberRole !== 'owner';
  const roleOptions: PortfolioRole[] = callerRole === 'owner' ? ['owner', 'manager', 'member'] : ['manager', 'member'];
  const cannotDemoteLastOwner = callerRole === 'owner' && memberRole === 'owner' && activeOwnerCount < 2;

  /** Renders one category of assigned assets as a grouped card list. */
  function renderAssignedAssetSection(title: string, assets: AssignedAsset[]) {
    return (
      <section className="grid gap-3" aria-label={title}>
        <TitleSet level={3} title={title} titleClassName="text-base leading-6" />
        <CardGroup gap={4} innerRadius={6}>
          {assets.length ? assets.map((asset) => (
            <CardGroupItem
              key={asset.id}
              href={`/access/portfolio/${encodeURIComponent(portfolioId)}/assignment?member_id=${encodeURIComponent(memberId)}&asset_id=${encodeURIComponent(asset.assetId)}`}
              title={asset.title}
              description={asset.description}
              iconKey={asset.profileImage ? undefined : asset.iconKey}
              leading={asset.profileImage ? (
                <LetterDisplayImage
                  src={asset.profileImage.src.includes('/_plain_') ? null : asset.profileImage.src}
                  displayName={asset.profileImage.displayName}
                  alt={asset.profileImage.displayName}
                  className="h-11 w-11 shrink-0 rounded-full"
                />
              ) : undefined}
            />
          )) : (
            <CardGroupItem title={`No ${title.toLowerCase()}`} description={`No ${title.toLowerCase()} are assigned to this member.`} />
          )}
        </CardGroup>
      </section>
    );
  }

  function handleRoleSave() {
    setError(null);
    startRoleTransition(async () => {
      const result = await updatePortfolioMemberRole({ portfolioId, memberId, role });
      if (result.success) router.refresh();
      else setError(result.error ?? 'Could not update this member role.');
    });
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <TitleSet level={2} title="Assigned assets" subtitle={`Assets this member can access in the portfolio.`} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
        {canManage && <CardGroup gap={4} innerRadius={6}>
            <CardGroupItem
              href={`/access/portfolios/${encodeURIComponent(portfolioId)}/members/${encodeURIComponent(memberId)}/assign`}
              title={`Assign assets to ${memberName}`}
              description="Grant this member access to assets in the portfolio."
              iconKey="access"
            />
          </CardGroup>}
        <div className="grid gap-5">
          {renderAssignedAssetSection('Assigned accounts', assignedAssets.filter((asset) => asset.category === 'account'))}
          {renderAssignedAssetSection('Assigned connections', assignedAssets.filter((asset) => asset.category === 'connection'))}
          {renderAssignedAssetSection('Assigned applications', assignedAssets.filter((asset) => asset.category === 'application'))}
        </div>
      </section>

      {canManage && <section className="grid gap-3">
        <TitleSet level={2} title="More Actions" subtitle="Manage this member’s portfolio role or membership." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
        <CardGroup gap={4} innerRadius={6}>
          {canEditRole && (
          <CardGroupItem id="portfolio-member-role" children={({ expanded, toggle }) => (
            <div className="w-full">
              <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between gap-4 text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0">
                  <span className="block font-medium">Upgrade the member role</span>
                  <span className="mt-1 block text-sm text-muted-foreground">Choose the role this member holds in the portfolio.</span>
                </span>
                  <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </button>
              <div className={`grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden={!expanded} inert={!expanded}>
                <div className="min-h-0 overflow-hidden">
                  <Separator className="my-4" />
                  <div className="grid gap-3">
                    <fieldset className="grid gap-2">
                      <legend className="sr-only">Portfolio role</legend>
                      <div className="flex flex-wrap gap-2">
                        {roleOptions.map((option) => {
                          const selected = role === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              aria-pressed={selected}
                              disabled={cannotDemoteLastOwner || rolePending}
                              onClick={() => setRole(option)}
                              className={cn(
                                'rounded-full border px-3 py-1.5 text-sm capitalize transition-colors',
                                selected
                                  ? 'border-foreground bg-foreground text-background'
                                  : 'border-border bg-background text-foreground hover:bg-muted',
                                (cannotDemoteLastOwner || rolePending) && 'cursor-not-allowed opacity-50',
                              )}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    {cannotDemoteLastOwner && <p className="text-sm text-muted-foreground">This member is the portfolio’s only owner and must remain an owner.</p>}
                    {role !== memberRole && !cannotDemoteLastOwner && (
                      <div>
                        <Button htmlType="button" type="solid" variant="primary" disabled={rolePending} onClick={handleRoleSave}>
                          {rolePending ? 'Saving…' : 'Update role'}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )} />
          )}
          {callerRole === 'manager' && memberRole === 'owner' && (
            <CardGroupItem children={() => (
              <div className="w-full">
                <span className="block font-medium">Upgrade the member role</span>
                <span className="mt-1 block text-sm text-muted-foreground">Managers cannot change an owner’s role.</span>
              </div>
            )} />
          )}

          <CardGroupItem id="remove-portfolio-member" children={() => (
            (canRemoveMember || cannotDemoteLastOwner) ? (
                <RemoveMemberButton
                  label="Remove member"
                  confirmTitle={cannotDemoteLastOwner ? 'Cannot remove the only owner' : 'Remove this member from the portfolio?'}
                  confirmDescription={`This removes ${memberName} and their portfolio access grants.`}
                  action={removePortfolioMemberFromPortfolio.bind(null, portfolioId, memberId)}
                  redirectTo={`/access/portfolios/${encodeURIComponent(portfolioId)}/members`}
                  blockedMessage={cannotDemoteLastOwner ? 'The only owner cannot be removed. Add another owner first.' : undefined}
                  triggerContent={(
                    <div className="flex w-full items-center justify-between gap-4 text-left">
                      <span className="min-w-0">
                        <span className="block font-medium">Remove from portfolio</span>
                        <span className="mt-1 block text-sm text-muted-foreground">Remove this member and their portfolio access grants.</span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                    </div>
                  )}
                />
              ) : (
                <div className="w-full">
                  <span className="block font-medium">Remove from portfolio</span>
                  <span className="mt-1 block text-sm text-muted-foreground">Remove this member and their portfolio access grants.</span>
                </div>
              )
          )} />
        </CardGroup>
      </section>}
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    </div>
  );
}

/** Shows member management controls while the page is loading. */
export function PortfolioMemberManagementSkeleton() {
  return <div className="grid gap-6" aria-busy="true"><div className="h-48 rounded-xl border bg-muted/40" /><div className="grid gap-3"><div className="h-8 w-44 rounded bg-muted" /><div className="h-20 rounded-xl border bg-muted/40" /></div><div className="h-8 w-36 rounded bg-muted" /><div className="grid gap-4"><div className="h-36 rounded-xl border bg-muted/40" /><div className="h-36 rounded-xl border bg-muted/40" /></div></div>;
}
