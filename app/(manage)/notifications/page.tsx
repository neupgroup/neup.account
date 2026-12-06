import { permission } from '@neup/logica/permission';
import { getActiveAccountId } from '@/services/account/verify';
import { NOTIFICATION_ACTION_PERMISSIONS } from '@/inapp/permissions/profile-permissions';
import { assertHasSelectedAccountAnyPermission } from '@/services/account/profile-permissions';
import { notFound } from 'next/navigation';
import NotificationsPageClient from './page.client';

const pagePermissions = [permission(NOTIFICATION_ACTION_PERMISSIONS.list, 'for_individual', 'page')];

export default async function NotificationsPage() {
    const accountId = await getActiveAccountId();
    if (!accountId) {
        notFound();
    }

    await assertHasSelectedAccountAnyPermission(accountId, [NOTIFICATION_ACTION_PERMISSIONS.list]);
    return <NotificationsPageClient />;
}
