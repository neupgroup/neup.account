"use client";

import { useMemo, type ElementType } from 'react';
import { ShieldCheck, Laptop, Link, AppWindow } from '@/components/icons';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { useSession } from '@/inapp/auth/session-context';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import {
    SECURITY_PERMISSION_GROUPS,
} from '@/inapp/permissions/security-permissions';

type SettingsItem = {
    id: string;
    href: string;
    icon: ElementType<{ className?: string }>;
    title: string;
    description: string;
    permissions: readonly string[];
    accountTypes: readonly string[];
};

const SETTINGS_ITEMS: SettingsItem[] = [
    {
        id: 'password-security',
        href: '/security/password',
        icon: ShieldCheck,
        title: 'Password and Security',
        description: 'Update your password and security settings.',
        permissions: SECURITY_PERMISSION_GROUPS.password,
        accountTypes: ['individual'],
    },
    {
        id: 'security-sessions',
        href: '/security/devices',
        icon: Laptop,
        title: 'Security and Session',
        description: 'Manage your active sessions and devices.',
        permissions: SECURITY_PERMISSION_GROUPS.devices,
        accountTypes: ['individual'],
    },
    {
        id: 'linked-accounts',
        href: '/access',
        icon: Link,
        title: 'Linked Accounts',
        description: 'Manage accounts linked to your profile.',
        permissions: [],
        accountTypes: ['individual'],
    },
    {
        id: 'access-control',
        href: '/access',
        icon: AppWindow,
        title: 'Access and Control',
        description: 'Control which apps can access your data.',
        permissions: SECURITY_PERMISSION_GROUPS.thirdParty,
        accountTypes: ['individual'],
    },
];

export function SettingsCard() {
    const { permissions, profile, loading, isManaging } = useSession();

    const visibleItems = useMemo(() => {
        if (!profile || profile.accountType !== 'individual' || !permissions) {
            return [];
        }

        return SETTINGS_ITEMS.filter((item) =>
            item.accountTypes.includes(profile.accountType ?? '') &&
            (item.id.startsWith('security-')
                ? !isManaging
                : hasAnyPermission(permissions, item.permissions))
        );
    }, [isManaging, permissions, profile]);

    if (loading) {
        return (
            <div className="space-y-2">
                <TitleSet level={1}
                    title="Account Settings"
                    subtitle="Manage your account security and preferences." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
                />
                <CardGroupSkeleton count={4} />
            </div>
        );
    }

    if (visibleItems.length === 0) {
        return null;
    }

    return (
         <div className="space-y-2">
            <TitleSet level={1}
                title="Account Settings"
                subtitle="Manage your account security and preferences." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
            />
            <CardGroup>
                {visibleItems.map((item) => (
                    <CardGroupItem
                        key={item.id}
                        href={item.href}
                        icon={item.icon}
                        title={item.title}
                        description={item.description}
                    />
                ))}
            </CardGroup>
        </div>
    );
}
