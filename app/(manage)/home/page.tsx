import type { Metadata } from 'next';
import { checkPermissions, getAccountType } from '@/services/user';
import { notFound } from 'next/navigation';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { BillingCard } from '@/components/dashboard/billing-card';
import { SettingsCard } from '@/components/dashboard/settings-card';
import { WarningDisplay } from '@/components/warning-display';
import { getActiveAccountId } from '@/services/account/verify';
import { NotificationsCard } from '@/components/dashboard/notifications-card';
import { ManageStatsCard } from '@/components/dashboard/manage-stats-card';
import { FindUserCard } from '@/components/dashboard/find-user-card';
import { SystemToolsCard } from '@/components/dashboard/system-tools-card';
import { formMetadata } from '@neup/core/metadata';
import { permission } from '@neup/logica/permission';
import { HomepageSearchExperience } from '@/components/dashboard/homepage-search-experience';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = formMetadata({ title: 'Homepage' });

const pagePermissions = [
  permission('neup_account.notifications.list', 'for_individual', 'page'),
  permission('payment.subscriptions.show', 'for_individual', 'page'),
  permission('root.account.view', 'for_individual', 'page'),
];

export default async function HomePage() {
    const accountId = await getActiveAccountId();

    if (!accountId) {
      notFound();
    }

    const accountType = await getAccountType(accountId);

    const showPersonalSettings = accountType === 'individual';

    const [canViewNotifications, canViewBilling, canFindUser] = await Promise.all([
        checkPermissions(['neup_account.notifications.list']),
        checkPermissions(['payment.subscriptions.show']),
        checkPermissions(['root.account.view']),
    ]);
    
    return (
        <HomepageSearchExperience>
            <div className="grid gap-8">
                <DashboardHeader accountId={accountId} />
                <WarningDisplay />
                {canViewNotifications && <NotificationsCard />}
                {showPersonalSettings && <SettingsCard />}
                {canViewBilling && <BillingCard />}
                <ManageStatsCard />
                {canFindUser && <FindUserCard />}
                <SystemToolsCard />
            </div>
        </HomepageSearchExperience>
    )
}
