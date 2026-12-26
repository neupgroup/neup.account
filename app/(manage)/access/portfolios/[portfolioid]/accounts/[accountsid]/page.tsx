import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { PortfolioBackLink } from '../../../_components/portfolio-back-link';
import Link from 'next/link';
import { RemoveMemberButton } from '../../../../_components/remove-member-button';
import { removePortfolioAccountAsset } from '@/services/manage/portfolios/asset-actions';

export const metadata: Metadata = formMetadata({ title: 'Portfolio Account' });

type PageProps = { params: Promise<{ portfolioid: string; accountsid: string }> };

/** Shows account details for an account asset in the selected portfolio. */
export default async function PortfolioAccountDetailPage({ params }: PageProps) {
  const [{ portfolioid, accountsid }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, portfolioid);
  const asset = portfolio?.assets.find((entry) => entry.type === 'account' && entry.childAccount?.id === accountsid);
  const account = asset?.childAccount;
  if (!portfolio || !asset || !account) notFound();

  const name = account.brandProfile?.brandName || account.displayName || [account.individualProfile?.firstName, account.individualProfile?.lastName].filter(Boolean).join(' ') || 'Account';
  const displayName = account.displayName || name;
  const profileImage = resolveDisplayImage({
    displayImage: account.displayImage,
    accountType: account.accountType,
    gender: extractGenderFromDetails({
      accountDetails: account.details,
      individualDetails: account.individualProfile?.details,
    }),
  });
  const actor = portfolio.members.find((member) => member.childAccount.id === accountId && member.status === 'active');
  const isOwner = portfolio.accountId === accountId || actor?.role === 'owner';
  const canManage = isOwner || actor?.role === 'manager';
  const assignHref = `/access/portfolios/${encodeURIComponent(portfolio.id)}/assign?assetAccount=${encodeURIComponent(account.id)}`;

  return (
    <main className="grid gap-6">
      <PortfolioBackLink href={`/access/portfolios/${encodeURIComponent(portfolio.id)}/accounts`} />
      <header className="flex items-center gap-4">
        <LetterDisplayImage
          src={profileImage.includes('/_plain_') ? null : profileImage}
          displayName={displayName}
          alt={displayName}
          className="h-14 w-14 shrink-0 rounded-full"
        />
        <TitleSet
          level={1}
          title={name}
          subtitle={`${portfolio.name} · ${account.accountType}`}
          titleClassName="text-2xl leading-8"
          subtitleClassName="text-sm leading-6"
        />
      </header>
      <section className="grid gap-2">
        <TitleSet level={2} title="Portfolio access" subtitle="This account is included in the portfolio as an asset." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
        <CardGroup>
          <CardGroupItem title="Status" description={asset.status} iconKey="access" />
          <CardGroupItem title="Account type" description={account.accountType} iconKey="building" />
        </CardGroup>
      </section>
      {canManage && (
        <section className="grid gap-3">
          <TitleSet level={2} title="Manage account access" subtitle="Assign this account to a portfolio member or remove it from the portfolio." titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <div className="flex flex-wrap gap-2">
            <Link href={assignHref} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">Assign to member</Link>
            {isOwner && <Link href={`${assignHref}&memberAccount=${encodeURIComponent(accountId)}`} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">Assign to yourself</Link>}
            <RemoveMemberButton
              label="Remove from the portfolio"
              confirmTitle="Remove account from portfolio?"
              confirmDescription={`This moves ${displayName} from ${portfolio.name} to your account.`}
              action={removePortfolioAccountAsset.bind(null, portfolio.id, asset.id)}
              redirectTo={`/access/portfolios/${encodeURIComponent(portfolio.id)}/accounts`}
            />
          </div>
        </section>
      )}
    </main>
  );
}

/** Shows the account detail layout while portfolio data loads. */
export function PortfolioAccountDetailPageSkeleton() {
  return (
    <main className="grid gap-6" aria-busy="true" aria-label="Loading portfolio account">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-muted" />
        <div className="grid gap-2">
          <div className="h-8 w-56 rounded bg-muted" />
          <div className="h-5 w-72 rounded bg-muted/60" />
        </div>
      </div>
      <section className="grid gap-2">
        <div className="h-7 w-40 rounded bg-muted" />
        <div className="h-20 rounded-2xl bg-muted/60" />
      </section>
    </main>
  );
}
