import type { Metadata } from 'next';
import { getAccountType, getCurrentAccountPermission } from '@/services/user';
import { notFound } from 'next/navigation';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { BillingCard } from '@/components/dashboard/billing-card';
import { SettingsCard } from '@/components/dashboard/settings-card';
import { WarningDisplay } from '@/components/warning-display';
import { NotificationsCard } from '@/components/dashboard/notifications-card';
import { ManageStatsCard } from '@/components/dashboard/manage-stats-card';
import { FindUserCard } from '@/components/dashboard/find-user-card';
import { SystemToolsCard } from '@/components/dashboard/system-tools-card';
import { formMetadata } from '@neup/core/metadata';
import { HomepageSearchExperience } from '@/components/dashboard/homepage-search-experience';
import { getPersonalAccountId } from '@/services/account/verify';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = formMetadata({ title: 'Homepage' });

type HomePageProps = {
    searchParams: Promise<{ workingProfile?: string }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);

    if (!accountId) {
      notFound();
    }

    const accountType = await getAccountType(accountId);

    const showPersonalSettings = accountType === 'individual';

    const [permissions, personalAccountId] = await Promise.all([
        getCurrentAccountPermission(accountId),
        getPersonalAccountId(),
    ]);
    const isManagingOtherAccount = accountId !== personalAccountId;
    const canViewNotifications = hasAnyPermission(permissions, ['neup_account.notifications.list']);
    const canViewBilling = hasAnyPermission(permissions, ['payment.subscriptions.show']);
    const canFindUser = hasAnyPermission(permissions, ['root.account.view']);
    
    return (
        <HomepageSearchExperience workingProfile={workingProfile || accountId}>
            <div className="grid gap-8">
                <DashboardHeader accountId={accountId} workingProfile={workingProfile || accountId} />
                <WarningDisplay accountId={accountId} />
                {canViewNotifications && <NotificationsCard accountId={accountId} workingProfile={workingProfile || accountId} />}
                {showPersonalSettings && <SettingsCard accountType={accountType} permissions={permissions} isManaging={isManagingOtherAccount} />}
                {canViewBilling && <BillingCard />}
                {!isManagingOtherAccount && <ManageStatsCard permissions={permissions} />}
                {!isManagingOtherAccount && canFindUser && <FindUserCard />}
                {!isManagingOtherAccount && <SystemToolsCard permissions={permissions} />}
            </div>
        </HomepageSearchExperience>
    )
}
