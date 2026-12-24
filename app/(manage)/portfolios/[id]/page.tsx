import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { getPersonalAccountId } from '@/services/account/verify';
import { getAccountPortfolio } from '@/services/manage/portfolios';

type PageProps = { params: Promise<{ id: string }> };

type PortfolioAccountLabel = {
  id: string;
  displayName: string | null;
  accountType: string;
  brandProfile: { brandName: string | null } | null;
  individualProfile: { firstName: string | null; lastName: string | null } | null;
};

/** Returns the best available display name for a portfolio member or account asset. */
function getAccountLabel(account: PortfolioAccountLabel) {
  const individualName = [account.individualProfile?.firstName, account.individualProfile?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  return account.brandProfile?.brandName || account.displayName || individualName || 'Account';
}

/** Returns the display label and icon for an asset in the portfolio. */
function getAssetPresentation(asset: {
  type: string;
  status: string;
  childAccount: PortfolioAccountLabel | null;
  childApplication: { id: string; name: string; description: string | null } | null;
  childConnection: {
    account: { id: string; displayName: string | null };
    application: { id: string; name: string };
  } | null;
}) {
  if (asset.childAccount) {
    return {
      title: getAccountLabel(asset.childAccount),
      description: `${asset.childAccount.accountType} account · ${asset.status}`,
      iconKey: 'building' as const,
    };
  }
  if (asset.childApplication) {
    return {
      title: asset.childApplication.name,
      description: asset.childApplication.description || `Application · ${asset.status}`,
      iconKey: 'application' as const,
    };
  }
  if (asset.childConnection) {
    return {
      title: asset.childConnection.application.name,
      description: `Connection for ${asset.childConnection.account.displayName || 'account'} · ${asset.status}`,
      iconKey: 'access' as const,
    };
  }
  return {
    title: 'Portfolio asset',
    description: `${asset.type} · ${asset.status}`,
    iconKey: 'access' as const,
  };
}

/** Defines metadata for a portfolio detail page. */
export async function generateMetadata(): Promise<Metadata> {
  return formMetadata({ title: 'Portfolio Details' });
}

/** Shows portfolio assets and members to an active portfolio member. */
export default async function PortfolioDetailPage({ params }: PageProps) {
  const [{ id }, accountId] = await Promise.all([params, getPersonalAccountId()]);
  if (!accountId) notFound();

  const portfolio = await getAccountPortfolio(accountId, id);
  if (!portfolio) notFound();

  return (
    <main className="grid gap-8">
      <BackButton backsTo="/portfolios" />
      <TitleSet
        level={1}
        title={portfolio.name}
        subtitle="Portfolio assets and members."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Assets"
          subtitle={`${portfolio.assets.length} ${portfolio.assets.length === 1 ? 'asset' : 'assets'} in this portfolio.`}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        {portfolio.assets.length === 0 ? (
          <CardGroup>
            <CardGroupItem title="No assets yet" description="Accounts, applications, and connections added to this portfolio will appear here." />
          </CardGroup>
        ) : (
          <CardGroup>
            {portfolio.assets.map((asset) => {
              const presentation = getAssetPresentation(asset);
              return (
                <CardGroupItem
                  key={asset.id}
                  iconKey={presentation.iconKey}
                  title={presentation.title}
                  description={presentation.description}
                />
              );
            })}
          </CardGroup>
        )}
      </section>

      <section className="grid gap-2">
        <TitleSet
          level={2}
          title="Members"
          subtitle={`${portfolio.members.length} ${portfolio.members.length === 1 ? 'member' : 'members'} in this portfolio.`}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        {portfolio.members.length === 0 ? (
          <CardGroup>
            <CardGroupItem title="No members yet" description="People added to this portfolio will appear here." />
          </CardGroup>
        ) : (
          <CardGroup>
            {portfolio.members.map((member) => (
              <CardGroupItem
                key={member.id}
                iconKey="access"
                title={getAccountLabel(member.account)}
                description={`${member.role} · ${member.status}`}
              />
            ))}
          </CardGroup>
        )}
      </section>
    </main>
  );
}

/** Shows the portfolio detail page layout while its assets and members are loading. */
export function PortfolioDetailPageSkeleton() {
  return (
    <main className="grid gap-8" aria-busy="true" aria-label="Loading portfolio">
      <div className="h-5 w-24 rounded bg-muted" />
      <div className="grid gap-2">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-5 w-56 rounded bg-muted/60" />
      </div>
      <section className="grid gap-2">
        <div className="h-7 w-32 rounded bg-muted" />
        <CardGroupSkeleton count={3} />
      </section>
      <section className="grid gap-2">
        <div className="h-7 w-32 rounded bg-muted" />
        <CardGroupSkeleton count={2} />
      </section>
    </main>
  );
}
