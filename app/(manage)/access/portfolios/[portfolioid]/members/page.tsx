import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getSelectedAccountPortfolio } from '@/services/manage/portfolios';
import { PortfolioSectionPage } from '../../_components/portfolio-section-page';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Team' });

/** Lists members from the requested portfolio. */
export default async function PortfolioTeamPage({ params }: { params: Promise<{ portfolioid: string }> }) {
  const [{ portfolioid: requestedId }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();
  const portfolio = await getSelectedAccountPortfolio(accountId, requestedId);
  if (!portfolio) notFound();

  return (
    <PortfolioSectionPage
      portfolioId={portfolio.id}
      portfolioName={portfolio.name}
      title="Team"
      activePath="members"
      showSectionNav={false}
      items={portfolio.members.map((member) => {
        const account = member.childAccount;
        const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
        return { id: member.id, title: name, description: `${member.role} · ${member.status}`, iconKey: 'access' as const };
      })}
      emptyTitle="No team members in this portfolio"
      emptyDescription="Portfolio members will appear here."
    />
  );
}
