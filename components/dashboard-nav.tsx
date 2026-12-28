'use client';

import { permission } from '@neup/logica/permission';
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { NavLink } from "@neup/components/ui/nav-link"
import { type NavSection, navItems, allPermissionsMap, withWorkingProfile } from "./nav-data"
import { Skeleton } from "@neup/components/ui/skeleton";
import { useSession } from "@/inapp/auth/session-context";
import { switchToPersonal } from "@/services/auth/switch";
import { hasAnyPermission, PROFILE_NAV_PERMISSIONS } from "@/inapp/permissions/profile-permissions";
import { DATA_PRIVACY_NAV_PERMISSIONS } from "@/inapp/permissions/data-permissions";
import { RefreshCw } from '@/components/icons';
import { FlowLink } from '@/components/flow-link';

const componentPermissions = [
    permission('neup_account.notifications.list', 'for_individual', 'component'),
    permission('application.view', 'for_individual', 'component'),
    permission('payment.method.show', 'for_individual', 'component'),
    permission('payment.transactions.show', 'for_individual', 'component'),
    permission('payment.subscriptions.show', 'for_individual', 'component'),
    permission('payment.purchase_neup_pro.view', 'for_individual', 'component'),
];

type DashboardNavProps = {
    activeProfile: { displayName: string | null; neupId: string | null } | null;
    activePermissions: string[] | null;
    activeAccountLoading: boolean;
    activeIsManaging: boolean;
};

export function DashboardNav({ activeProfile, activePermissions, activeAccountLoading, activeIsManaging }: DashboardNavProps) {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { refetch, loading: sessionLoading } = useSession();
    const [isSwitching, startSwitchTransition] = useTransition();
    const workingProfile = searchParams.get('workingProfile')?.trim() || null;
    const permissions = activePermissions;
    const isManaging = activeIsManaging;
    const loading = activeAccountLoading || (!activePermissions && sessionLoading);

    const handleSwitchBack = () => {
        startSwitchTransition(async () => {
            await switchToPersonal();
            refetch();
            router.replace('/home');
            router.refresh();
        });
    };

    const navConfig: NavSection[] | null = useMemo(() => {
        if (loading || !permissions) return null;

        const navItemsWithPerms = (items: Omit<any, 'requiredPermissions' | 'iconName'>[]): any[] => {
            return items.map(item => ({
                ...item,
                requiredPermissions: allPermissionsMap[item.label] || []
            })).filter(item => hasAnyPermission(permissions, item.requiredPermissions));
        };

        const accountNavItems = isManaging
            ? [{ href: '__switch_back__', label: 'Switch Back', description: 'Return to your personal account.', icon: RefreshCw }, ...navItems.accountNav]
            : navItems.accountNav;

        const visibleNeupIdNav = navItems.neupIdNav;
        const visibleRootNav = navItemsWithPerms(navItems.rootNav);
        const visibleAccountNav = navItemsWithPerms(accountNavItems);

        const activeNeupId = activeProfile?.neupId ?? null;
        const primaryNeupId = activeNeupId ? `@${activeNeupId}` : 'NeupID';
        const title = activeProfile?.displayName || (isManaging ? 'Account' : primaryNeupId);

        const config: NavSection[] = [];

        if (isManaging) {
            const managedPrimaryItems = [
                { href: "/home", label: "Dashboard", description: "Your central account management hub.", icon: navItems.neupIdNav[0].icon, requiredPermissions: [] as string[] },
                { href: "/profile", label: "Brand Info", description: "Manage profile details.", icon: navItems.neupIdNav[1].icon, requiredPermissions: [] as string[] },
                { href: "/notifications", label: "Notifications", description: "View and manage account notifications.", icon: navItems.neupIdNav[2].icon, requiredPermissions: [] as string[] },
                { href: "/data", label: "Data & Privacy", description: "View data access, activity, and privacy controls for this account.", icon: navItems.neupIdNav[4].icon, requiredPermissions: DATA_PRIVACY_NAV_PERMISSIONS },
                { href: "/access", label: "Access & Control", description: "Manage access, people, and linked accounts for this brand.", icon: navItems.neupIdNav[6].icon, requiredPermissions: [] as string[] },
                { href: "/integrations", label: "Integrations", description: "Connect accounts from other platforms.", icon: navItems.neupIdNav[7].icon, requiredPermissions: [] as string[] },
                { href: "/application", label: "Applications", description: "Manage applications owned by this brand account.", icon: navItems.neupIdNav[5].icon, requiredPermissions: ['application.view'] },
                { href: "/payment", label: "Payment & Subscription", description: "Manage billing and subscriptions for this account.", icon: navItems.neupIdNav[8].icon, requiredPermissions: ['payment.method.show', 'payment.transactions.show', 'payment.subscriptions.show', 'payment.purchase_neup_pro.view'] },
            ].filter((item) => hasAnyPermission(permissions, item.requiredPermissions));

            if (managedPrimaryItems.length > 0) {
                config.push({ title: title || "Brand", items: managedPrimaryItems });
            }
            config.push({ title: "Account", items: visibleAccountNav });
        } else {
            if (visibleNeupIdNav.length > 0) {
                config.push({ title: primaryNeupId, items: visibleNeupIdNav });
            }
            if (visibleRootNav.length > 0) {
                config.push({ title: "Root", items: visibleRootNav });
            }
            if (visibleAccountNav.length > 0) {
                config.push({ title: "Account", items: visibleAccountNav });
            }
        }

        return config;

    }, [permissions, isManaging, activeProfile, loading]);

    // Find the single active item: the one with the longest href that matches the current path
    const activeHref = useMemo(() => {
        if (!navConfig) return null;
        const allItems = navConfig.flatMap(section => section.items);
        const matchingItems = allItems.filter(item => {
            if (item.href === '/home') {
                return pathname === '/home' || pathname === '/';
            }
            return pathname === item.href || pathname.startsWith(item.href + '/');
        });
        if (matchingItems.length === 0) return null;
        return matchingItems.reduce((longest, item) =>
            item.href.length > longest.href.length ? item : longest
        ).href;
    }, [navConfig, pathname]);

    if (loading || !navConfig) {
        return (
            <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="space-y-2">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <nav className="grid items-start gap-2 text-sm font-medium">
            {navConfig.map((section: NavSection) => (
                <div key={section.title} className="mt-3">
                    {section.title && (
                        <div className="flex justify-between items-center px-3 py-2 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
                            <span className="block min-w-0 truncate whitespace-nowrap" title={section.title}>{section.title}</span>
                        </div>
                    )}
                    <div className="flex flex-col gap-1">
                        {section.items.map((item) => {
                            if (item.href === '__switch_back__') {
                                return (
                                    <FlowLink
                                        href="/home"
                                        key="switch-back"
                                        onClick={(event) => {
                                            event.preventDefault();
                                            if (!isSwitching) handleSwitchBack();
                                        }}
                                        aria-disabled={isSwitching}
                                        className="flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-sm tracking-normal text-muted-foreground transition-colors duration-600 hover:bg-primary/10 hover:text-primary-hover active:bg-primary/20 active:text-primary-active aria-disabled:pointer-events-none aria-disabled:opacity-60"
                                    >
                                        {item.icon && <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                                        {isSwitching ? 'Switching…' : item.label}
                                    </FlowLink>
                                );
                            }
                            const isActive = item.href === activeHref;
                            return (
                                <NavLink
                                    key={item.href}
                                    href={withWorkingProfile(item.href, workingProfile)}
                                    active={isActive}
                                    className={`w-full rounded-full px-3 py-2 text-sm tracking-normal transition-colors hover:bg-primary/10 hover:text-primary-hover active:bg-primary/20 ${isActive ? 'font-semibold' : 'font-medium'}`}
                                >
                                    {item.icon && <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                                    <span>{item.label}</span>
                                </NavLink>
                            );
                        })}
                    </div>
                </div>
            ))}
        </nav>
    );
}
