import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { getPortfolioMemberAccess } from '@/services/manage/portfolios/member-access';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { PortfolioBackLink } from '../../../_components/portfolio-back-link';
import { PortfolioMemberManagement, PortfolioMemberManagementSkeleton } from './portfolio-member-management';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Member Access' });

type PageProps = { params: Promise<{ portfolioid: string; memberid: string }> };

/** Shows active Access grants for a member within the selected portfolio. */
export default async function PortfolioMemberAccessPage({ params }: PageProps) {
  const [{ portfolioid, memberid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  if (!portfolio) notFound();
  const member = portfolio.members.find((entry) => entry.id === memberid);
  if (!member) notFound();

  const grants = await getPortfolioMemberAccess(portfolio.id, member.id);
  const memberAccount = member.childAccount;
  const memberName = memberAccount.brandProfile?.brandName || memberAccount.displayName || [memberAccount.individualProfile?.firstName, memberAccount.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const memberDisplayName = memberAccount.displayName || memberName;
  const memberImage = resolveDisplayImage({
    displayImage: memberAccount.displayImage,
    accountType: memberAccount.accountType,
    gender: extractGenderFromDetails({
      accountDetails: memberAccount.details,
      individualDetails: memberAccount.individualProfile?.details,
    }),
  });
  const callerMembership = portfolio.members.find((entry) => entry.childAccount.id === accountId && entry.status === 'active');
  const callerRole = portfolio.accountId === accountId ? 'owner' : callerMembership?.role ?? null;
  const activeOwnerCount = portfolio.members.filter((entry) => entry.status === 'active' && entry.role === 'owner').length;
  const items = grants.map((grant) => {
    if (grant.assetAccount) {
      const account = grant.assetAccount;
      const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
      const displayName = account.displayName || name;
      return {
        id: grant.id,
        assetId: grant.assetId,
        category: 'account' as const,
        title: name,
        description: `Account · ${grant.roleName || grant.role.name}`,
        iconKey: 'building' as const,
        profileImage: {
          src: resolveDisplayImage({
            displayImage: account.displayImage,
            accountType: account.accountType,
            gender: extractGenderFromDetails({ accountDetails: account.details, individualDetails: account.individualProfile?.details }),
          }),
          displayName,
        },
      };
    }
    if (grant.assetApplication) {
      return {
        id: grant.id,
        assetId: grant.assetId,
        category: 'application' as const,
        title: grant.assetApplication.name,
        description: `Application · ${grant.roleName || grant.role.name}`,
        iconKey: 'application' as const,
        profileImage: {
          src: grant.assetApplication.icon || '',
          displayName: grant.assetApplication.name,
        },
      };
    }
    if (grant.assetConnection) {
      const connectionImage = resolveDisplayImage({
        displayImage: grant.assetConnection.displayImage,
        accountType: grant.assetConnection.accountType,
        gender: extractGenderFromDetails({ accountDetails: grant.assetConnection.details }),
      });
      return {
        id: grant.id,
        assetId: grant.assetId,
        category: 'connection' as const,
        title: grant.assetConnection.displayName || 'Connection',
        description: `Connection · ${grant.roleName || grant.role.name}`,
        iconKey: 'access' as const,
        profileImage: {
          src: connectionImage,
          displayName: grant.assetConnection.displayName || 'Connection',
        },
      };
    }
    return {
      id: grant.id,
      assetId: grant.assetId,
      category: 'account' as const,
      title: 'Portfolio asset',
      description: grant.roleName || grant.role.name,
      iconKey: 'access' as const,
    };
  });

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/members`} />
      <header className="flex items-center gap-4">
        <LetterDisplayImage
          src={memberImage.includes('/_plain_') ? null : memberImage}
          displayName={memberDisplayName}
          alt={memberDisplayName}
          className="h-14 w-14 shrink-0 rounded-full"
        />
        <TitleSet
          level={1}
          title={memberName}
          subtitle={`${portfolio.name} · ${member.role} · ${member.status}`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </header>
      <PortfolioMemberManagement
        portfolioId={portfolio.id}
        memberId={member.id}
        memberName={memberName}
        memberRole={member.role}
        callerRole={callerRole}
        activeOwnerCount={activeOwnerCount}
        assignedAssets={items}
      />
    </main>
  );
}

/** Shows the member access layout while grant data loads. */
export function PortfolioMemberAccessPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio member access">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="flex items-center gap-4"><div className="h-14 w-14 rounded-full bg-muted" /><div className="grid gap-2"><div className="h-8 w-56 rounded bg-muted" /><div className="h-5 w-72 rounded bg-muted/60" /></div></div>
      <PortfolioMemberManagementSkeleton />
      <div className="grid gap-3"><div className="h-8 w-40 rounded bg-muted" /><div className="h-20 rounded-xl bg-muted/60" /></div>
    </main>
  );
}
