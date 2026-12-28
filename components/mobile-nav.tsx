'use client';

import { permission } from "@neup/logica/permission";
import React, { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Card,
    CardContent,
} from "@neup/components/ui/card";
import { RefreshCw } from "@/components/icons";
import { type NavSection, navItems, allPermissionsMap, withWorkingProfile } from "./nav-data";
import { ListItem } from "@/components/ui/ListItem";
import { useSession } from "@/inapp/auth/session-context";
import { getWorkingProfileSummary } from "@/components/working-profile-summary";
import { Skeleton } from "@neup/components/ui/skeleton";
import { switchToPersonal } from "@/services/auth/switch";
import { hasAnyPermission, PROFILE_NAV_PERMISSIONS } from "@/inapp/permissions/profile-permissions";
import { redirectInApp } from "@neup/core/helpers/link/navigation";
import { DATA_PRIVACY_NAV_PERMISSIONS } from "@/inapp/permissions/data-permissions";
import { FlowLink } from '@/components/flow-link';

const componentPermissions = [
    permission("neup_account.notifications.list", "for_individual", "component"),
    permission("application.view", "for_individual", "component"),
    permission("payment.method.show", "for_individual", "component"),
    permission("payment.transactions.show", "for_individual", "component"),
    permission("payment.subscriptions.show", "for_individual", "component"),
    permission("payment.purchase_neup_pro.view", "for_individual", "component"),
];

// Return the configured navigation items with their labels and matching icons.
export function MobileNav() {
    const { permissions, isManaging, profile, loading, refetch } = useSession();
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isSwitching, startSwitchTransition] = useTransition();
    const [workingProfileNeupId, setWorkingProfileNeupId] = useState<string | null>(null);
    const [workingProfileName, setWorkingProfileName] = useState<string | null>(null);
    const workingProfile = searchParams.get('workingProfile')?.trim() || null;

    useEffect(() => {
        let isMounted = true;

        if (!workingProfile) {
            setWorkingProfileNeupId(null);
            setWorkingProfileName(null);
            return () => { isMounted = false; };
        }

        getWorkingProfileSummary(workingProfile)
            .then((summary) => {
                if (!isMounted) return;
                setWorkingProfileNeupId(summary?.neupIdPrimary ?? null);
                setWorkingProfileName(summary?.nameDisplay ?? null);
            })
            .catch(() => {
                if (!isMounted) return;
                setWorkingProfileNeupId(null);
                setWorkingProfileName(null);
            });

        return () => { isMounted = false; };
    }, [workingProfile]);

    const handleSwitchBack = () => {
        startSwitchTransition(async () => {
            await switchToPersonal();
            refetch();
            redirectInApp(router, '/home');
            router.refresh();
        });
    };

    const navConfig: NavSection[] | null = useMemo(() => {
        if (loading || !permissions) return null;

        const navItemsWithPerms = (items: Omit<any, 'requiredPermissions'>[]): any[] => {
            return items.map(item => ({
                ...item,
                requiredPermissions: allPermissionsMap[item.label] || []
            })).filter(item => hasAnyPermission(permissions, item.requiredPermissions));
        };
        
        const accountNavItems = isManaging
            ? navItems.accountNav
                .concat([{ href: '__switch_back__', label: 'Switch Back', description: 'Return to your personal account.', icon: RefreshCw }])
            : navItems.accountNav;

        const visibleNeupIdNav = navItemsWithPerms(navItems.neupIdNav);
        const visibleRootNav = navItemsWithPerms(navItems.rootNav);
        const visibleAccountNav = navItemsWithPerms(accountNavItems);
        
        const activeNeupId = workingProfileNeupId || profile?.neupIdPrimary || null;
        const primaryNeupId = activeNeupId ? `@${activeNeupId}` : 'NeupID';
        const accountName = isManaging
            ? workingProfileName || profile?.nameDisplay || 'Account'
            : profile?.nameDisplay || primaryNeupId;

        const config: NavSection[] = [];
        
        if (isManaging) {
            const managedPrimaryItems = [
                { href: "/home", label: "Dashboard", description: "Your central account management hub.", icon: navItems.neupIdNav[0].icon, requiredPermissions: [] as string[] },
                { href: "/profile", label: "Brand Info", description: "Manage profile details.", icon: navItems.neupIdNav[1].icon, requiredPermissions: PROFILE_NAV_PERMISSIONS },
                { href: "/notifications", label: "Notifications", description: "View and manage account notifications.", icon: navItems.neupIdNav[2].icon, requiredPermissions: ['neup_account.notifications.list'] },
                { href: "/data", label: "Data & Privacy", description: "View data access, activity, and privacy controls for this account.", icon: navItems.neupIdNav[4].icon, requiredPermissions: DATA_PRIVACY_NAV_PERMISSIONS },
                { href: "/access", label: "Access & Control", description: "Manage access, people, and linked accounts for this brand.", icon: navItems.neupIdNav[6].icon, requiredPermissions: [] as string[] },
                { href: "/application", label: "Applications", description: "Manage applications owned by this brand account.", icon: navItems.neupIdNav[5].icon, requiredPermissions: ['application.view'] },
                { href: "/payment", label: "Payment & Subscription", description: "Manage billing and subscriptions for this account.", icon: navItems.neupIdNav[8].icon, requiredPermissions: ['payment.method.show', 'payment.transactions.show', 'payment.subscriptions.show', 'payment.purchase_neup_pro.view'] },
            ].filter((item) => hasAnyPermission(permissions, item.requiredPermissions));

            if (managedPrimaryItems.length > 0) {
                config.push({ title: accountName, items: managedPrimaryItems });
            }
             config.push({ title: "Account", items: visibleAccountNav });
        } else {
            if (visibleNeupIdNav.length > 0) {
                config.push({ title: accountName, items: visibleNeupIdNav });
            }
            if (visibleRootNav.length > 0) {
                config.push({ title: "Root", items: visibleRootNav });
            }
            if (visibleAccountNav.length > 0) {
                config.push({ title: "Account", items: visibleAccountNav });
            }
        }

        return config;
    }, [permissions, isManaging, profile, loading, workingProfileName, workingProfileNeupId]);

    if (loading || !navConfig) {
        return (
            <div className="grid gap-8">
                 <div>
                    <h1 className="font-bold tracking-tight text-2xl leading-8">NeupID</h1>
                    <p className="text-muted-foreground text-sm leading-6">
                        Navigate to different sections of your account.
                    </p>
                </div>
                <div className="space-y-2">
                    <Skeleton className="h-6 w-1/3" />
                    <Card><CardContent className="p-0 divide-y"><ListItemSkeleton /><ListItemSkeleton /><ListItemSkeleton /></CardContent></Card>
                </div>
            </div>
        )
    }

    return (
        <div className="grid gap-8">
             <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">NeupID</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    Navigate to different sections of your account.
                </p>
            </div>
            {navConfig.map((section: NavSection) => (
                 <div key={section.title || 'main'} className="space-y-2">
                    {section.title && <h2 className="truncate whitespace-nowrap font-semibold tracking-tight text-lg leading-7" title={section.title}>{section.title}</h2>}
                    <Card>
                        <CardContent className="divide-y p-0">
                           {section.items.map((item, index) => {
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
                                           className="flex items-center gap-4 py-4 px-4 w-full text-left hover:bg-muted/50 transition-colors aria-disabled:pointer-events-none aria-disabled:opacity-60"
                                       >
                                           {item.icon && <item.icon className="h-5 w-5 text-muted-foreground shrink-0" aria-hidden="true" />}
                                           <div className="flex-grow">
                                               <p className="text-sm font-medium">{isSwitching ? 'Switching…' : item.label}</p>
                                               <p className="text-xs text-muted-foreground">{item.description}</p>
                                           </div>
                                       </FlowLink>
                                   );
                               }
                               return (
                                   <ListItem key={index} href={withWorkingProfile(item.href, workingProfile)} title={item.label} description={item.description} icon={(item as any).icon} />
                               );
                           })}
                        </CardContent>
                    </Card>
                </div>
            ))}
        </div>
    )
}

const ListItemSkeleton = () => (
    <div className="flex items-center gap-4 py-4 px-4">
        <Skeleton className="h-6 w-6 rounded-full" />
        <div className="flex-grow space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
        </div>
        <Skeleton className="h-5 w-5" />
    </div>
)
