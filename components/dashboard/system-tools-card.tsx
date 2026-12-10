'use client';

import { useSession } from '@/inapp/auth/session-context';
import { Users, List, Terminal, AppWindow } from '@/components/icons';
import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';

const managementItems = [
    {
        href: '/manage/accounts',
        label: 'Accounts',
        description: 'Browse and manage all accounts in the system.',
        icon: Users,
        permission: 'root.account.view',
    },
    {
        href: '/manage/requests',
        label: 'Requests',
        description: 'Review and act on pending user requests.',
        icon: List,
        permission: 'requests.root_approval.view',
    },
    {
        href: '/data/appconnection?mode=root',
        label: 'Applications',
        description: 'Approve, reject, block, or activate applications.',
        icon: AppWindow,
        permission: 'application.view',
    },
    {
        href: '/site/config',
        label: 'Configurations',
        description: 'Manage payment settings and footer social accounts.',
        icon: Terminal,
        permission: 'root.payment_config.view',
    },
];

export function SystemToolsCard() {
    const { permissions, loading } = useSession();

    const visibleItems = managementItems.filter(
        (item) => !item.permission || permissions?.includes(item.permission)
    );

    if (!loading && visibleItems.length === 0) return null;

    return (
        <div className="space-y-2">
            <TitleSet level={1}
                title="System Tools"
                subtitle="Access administrative tools and system configurations." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
            />
            {loading ? (
                <CardGroupSkeleton count={managementItems.length} />
            ) : (
                <CardGroup>
                    {visibleItems.map((item) => (
                        <CardGroupItem
                            key={item.href}
                            href={item.href}
                            icon={item.icon}
                            title={item.label}
                            description={item.description}
                        />
                    ))}
                </CardGroup>
            )}
        </div>
    );
}
