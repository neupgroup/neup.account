import { BackButton } from '@neup/components/elements/backButton';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';

export type AccessGroupMember = {
  id: string;
  accountId: string;
  displayName: string;
  subtitle?: string;
};

export type AccessGroupAsset = {
  id: string;
  assetId: string;
  name: string;
  subtitle?: string;
  assetType: string;
};

export type AccessGroupViewProps = {
  /** Main page title — "Access & Control" */
  pageTitle: string;
  /** Main page description */
  pageDescription: string;
  showPageTitle?: boolean;
  /** Sub-heading — individual's name or portfolio name */
  name: string;
  /** Sub-heading description */
  description?: string;
  membersHref: string;
  connectionsHref: string;
  applicationsHref?: string;
  showMembers?: boolean;
  showConnections?: boolean;
  /** href for the back button — omit to hide (root /access page) */
  backHref?: string;
  /** Section 2 content — only rendered on the individual view */
  children?: React.ReactNode;
};

export function AccessGroupView({
  pageTitle,
  pageDescription,
  showPageTitle = true,
  name,
  description,
  membersHref,
  connectionsHref,
  applicationsHref,
  showMembers = true,
  showConnections = true,
  backHref,
  children,
}: AccessGroupViewProps) {
  return (
    <div className="grid gap-8">
      {backHref && <BackButton backsTo={backHref} />}

      {/* Main title */}
      {showPageTitle && <TitleSet level={1} title={pageTitle} subtitle={pageDescription} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6" />}

      {/* Section 1 */}
      <div className="space-y-2">
        <TitleSet level={2}
          title={name}
          subtitle={description ?? ''}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <CardGroup>
          {showMembers && (
            <CardGroupItem
              href={membersHref}
              iconKey="access"
              title="Team"
              description="See people who have access to this profile."
            />
          )}
          {showConnections && (
            <CardGroupItem
              href={connectionsHref}
              iconKey="appWindow"
              title="Applications Connected"
              description="See applications connected to this account."
            />
          )}
          {applicationsHref && (
            <CardGroupItem
              href={applicationsHref}
              iconKey="application"
              title="Portfolio Applications"
              description="See applications available through your portfolios."
            />
          )}
        </CardGroup>
      </div>

      {/* Section 2 — only on individual view (portfolios etc.) */}
      {children}
    </div>
  );
}
