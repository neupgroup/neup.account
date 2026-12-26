import type { Metadata } from 'next';
import { Card, CardContent } from "@neup/components/ui/card";
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { ListItem } from "@/components/ui/ListItem";
import { Bot, Github } from "@/components/icons";
import { formMetadata } from '@neup/core/metadata';
import { Badge } from '@neup/components/ui/badge';
import { FlowLink } from '@/components/flow-link';
import { ChevronRight } from '@/components/icons';
import { formatReadableDateTime } from '@neup/core/helpers/date';
import { getLatestLinkedAccount } from '@/services/bridge/linked-accounts';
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

    return (
        <FlowLink href={href} className="block transition-colors hover:bg-muted/50">
            <div className="flex items-center gap-4 px-4 py-4">
                <Github className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-grow">
                    <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{title}</p>
                        <Badge variant="outline" className="text-[10px] uppercase tracking-wide">Connected</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Linked on {formatReadableDateTime(connectedOn)}. Select to reconnect or refresh this link.
                    </p>
                </div>
                <ChevronRight className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
            </div>
        </FlowLink>
    );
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
            <Card>
                <CardContent className="p-0 divide-y">
                    {githubLinkedAccount ? (
                        <ConnectedGitHubListItem
                            href={githubLinkHref}
                            accountLabel={githubLinkedAccount.accountLabel}
                            connectedOn={githubLinkedAccount.createdOn}
                        />
                    ) : (
                        <ListItem
                            icon={Github}
                            title="Link GitHub Account"
                            description="Connect to GitHub now."
                            href={githubLinkHref}
                        />
                    )}
                    <ListItem
                        icon={Bot}
                        title="Link WhatsApp Account"
                        description="Connect your WhatsApp for notifications and services."
                        href={buildAccessHref('/integrations/whatsapp', hrefContext)}
                    />
                </CardContent>
            </Card>
        </div>
    );
}
