import { permission } from '@neup/logica/permission';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { SECURITY_PERMISSION_GROUPS } from '@/inapp/permissions/security-permissions';
import DataActivityPageClient from './page.client';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const pagePermissions = [
    permission('neup_account.security.recent_activities.view', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-data-activity-page
 * ::title Recent Activity Page
 *
 * Server entry point for the recent account activity screen.
 *
 * ::public
 *
 * This page checks recent-activity access and then renders the client page that displays account activity history.
 *
 * ::public end
 *
 * ::private
 *
 * Authorization uses the shared security permission group and resolves through `requireAnyPermission404()`.
 *
 * ::private end
 *
 * ::end
 */
export default async function DataActivityPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) notFound();
    await requireAnyPermission404(SECURITY_PERMISSION_GROUPS.recentActivities, accountId);
    return <DataActivityPageClient workingProfile={workingProfile || accountId} />;
}
