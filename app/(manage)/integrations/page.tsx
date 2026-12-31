import type { Metadata } from 'next';
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { formMetadata } from '@neup/core/metadata';
import { Badge } from '@neup/components/ui/badge';
import { formatReadableDateTime } from '@neup/core/helpers/date';
import { getLatestLinkedAccount } from '@/services/account/linked-accounts';
import { getActiveAccountId } from '@/services/account/verify';

export const metadata: Metadata = formMetadata({ title: 'Integrations' });

type PageProps = {
    searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

function ConnectedGitHubListItem({
    href,
    accountLabel,
    connectedOn,
}: {
    href: string;
    accountLabel: string | null;
    connectedOn: Date;
}) {
    const title = accountLabel
        ? `Connected to ${accountLabel}`
        : 'Connected to GitHub account';

    return <CardGroupItem
        href={href}
        iconKey="github"
        title={title}
        description={`Linked on ${formatReadableDateTime(connectedOn)}. Select to reconnect or refresh this link.`}
        trailing={<Badge variant="outline" className="text-[10px] uppercase tracking-wide">Connected</Badge>}
    />;
}

function buildAccessHref(pathname: string, context: { selectedProfile?: string; mode?: string; workingProfile?: string }) {
    const [basePathname, query = ''] = pathname.split('?', 2);
    const params = new URLSearchParams(query);

    if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
    if (context.mode) params.set('mode', context.mode);
    if (context.workingProfile) params.set('workingProfile', context.workingProfile);

    const nextQuery = params.toString();
    return nextQuery ? `${basePathname}?${nextQuery}` : basePathname;
}

export default async function LinkAccountsPage({ searchParams }: PageProps) {
    const { selectedProfile, mode, workingProfile } = await searchParams;
    const activeAccountId = selectedProfile || await getActiveAccountId();
    const hrefContext = { selectedProfile: activeAccountId ?? undefined, mode, workingProfile };
    const githubLinkHref = buildAccessHref('/integrations/github', hrefContext);
    const githubLinkedAccount = activeAccountId
        ? await getLatestLinkedAccount(activeAccountId, 'github')
        : null;

    return (
        <div className="grid gap-8">
            <BackButton backsTo={buildAccessHref('/access', hrefContext)} />
            <TitleSet level={1}
                title="Integrations"
                subtitle="Connect your accounts from other platforms to NeupID for a seamless experience."
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />
            <CardGroup>
                    {githubLinkedAccount ? (
                        <ConnectedGitHubListItem
                            href={githubLinkHref}
                            accountLabel={githubLinkedAccount.accountLabel}
                            connectedOn={githubLinkedAccount.createdOn}
                        />
                    ) : (
                        <CardGroupItem
                            iconKey="github"
                            title="Link GitHub Account"
                            description="Connect to GitHub now."
                            href={githubLinkHref}
                        />
                    )}
                    <CardGroupItem
                        iconKey="bot"
                        title="Link WhatsApp Account"
                        description="Connect your WhatsApp for notifications and services."
                        href={buildAccessHref('/integrations/whatsapp', hrefContext)}
                    />
            </CardGroup>
        </div>
    );
}
