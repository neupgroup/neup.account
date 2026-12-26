import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { BackButton } from '@neup/components/elements/backButton';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioMemberAccess } from '@/services/manage/portfolios/member-access';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { PortfolioMemberManagement, PortfolioMemberManagementSkeleton } from '../../_components/portfolio-member-management';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Member Access' });

type PageProps = { params: Promise<{ memberid: string }>; searchParams: Promise<{ portfolio?: string }> };

/** Shows active portfolio asset grants and role controls for a member. */
export default async function PortfolioMemberAccessPage({ params, searchParams }: PageProps) {
  const [{ memberid }, { portfolio: portfolioId }, accountId] = await Promise.all([params, searchParams, getPersonalAccountId()]);
  if (!accountId || !portfolioId) notFound();
  const portfolio = await getAccountPortfolio(accountId, portfolioId);
  if (!portfolio) notFound();
  const member = portfolio.members.find((entry) => entry.id === memberid);
  if (!member) notFound();
  const grants = await getPortfolioMemberAccess(portfolio.id, member.id);
  const account = member.childAccount;
  const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const displayName = account.displayName || name;
  const image = resolveDisplayImage({ displayImage: account.displayImage, accountType: account.accountType, gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }) });
  const callerMembership = portfolio.members.find((entry) => entry.childAccount.id === accountId && entry.status === 'active');
  const callerRole = portfolio.accountId === accountId ? 'owner' : callerMembership?.role ?? null;
  const activeOwnerCount = portfolio.members.filter((entry) => entry.status === 'active' && entry.role === 'owner').length;
  const assignedAssets = grants.map((grant) => {
    if (grant.assetAccount) {
      const asset = grant.assetAccount;
      const title = asset.brandProfile?.brandName || asset.displayName || [asset.individualProfile?.firstName, asset.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
      return { id: grant.id, assetId: grant.assetId, category: 'account' as const, title, description: `Account · ${grant.roleName || grant.role.name}`, iconKey: 'building' as const, profileImage: { src: resolveDisplayImage({ displayImage: asset.displayImage, accountType: asset.accountType, gender: extractGenderFromDetails({ accountDetails: asset.details, individualDetails: asset.individualProfile?.details }) }), displayName: asset.displayName || title } };
    }
    if (grant.assetApplication) return { id: grant.id, assetId: grant.assetId, category: 'application' as const, title: grant.assetApplication.name, description: `Application · ${grant.roleName || grant.role.name}`, iconKey: 'application' as const, profileImage: { src: grant.assetApplication.icon || '', displayName: grant.assetApplication.name } };
    if (grant.assetConnection) return { id: grant.id, assetId: grant.assetId, category: 'connection' as const, title: grant.assetConnection.displayName || 'Connection', description: `Connection · ${grant.roleName || grant.role.name}`, iconKey: 'access' as const };
    return { id: grant.id, assetId: grant.assetId, category: 'account' as const, title: 'Portfolio asset', description: grant.roleName || grant.role.name, iconKey: 'access' as const };
  });
  return <main className="grid gap-6"><BackButton backsTo={`/access/team?portfolio=${encodeURIComponent(portfolio.id)}`} /><header className="flex items-center gap-4"><LetterDisplayImage src={image.includes('/_plain_') ? null : image} displayName={displayName} alt={displayName} className="h-14 w-14 shrink-0 rounded-full" /><TitleSet level={1} title={name} subtitle={`${portfolio.name} · ${member.role} · ${member.status}`} titleClassName="text-2xl leading-8" /></header><PortfolioMemberManagement portfolioId={portfolio.id} memberId={member.id} memberName={name} memberRole={member.role} callerRole={callerRole} activeOwnerCount={activeOwnerCount} assignedAssets={assignedAssets} /></main>;
}

/** Shows the portfolio member access layout while data loads. */
export function PortfolioMemberAccessPageSkeleton() { return <main className="grid gap-6" aria-busy="true"><div className="h-5 w-24 rounded bg-muted" /><PortfolioMemberManagementSkeleton /></main>; }
