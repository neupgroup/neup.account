import { permission } from '@neup/logica/permission';
import { getCurrentAccountPermission } from '@/services/user';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';
import DataAndPrivacyPage from './page.client';

const pagePermissions = [
  permission('neup_account.data.agreed_terms.view', 'for_individual', 'page'),
  permission('neup_account.data.delete_account.start', 'for_individual', 'page'),
  permission('neup_account.data.deactivate_account.start', 'for_individual', 'page'),
  permission('neup_account.data.materialization.view', 'for_individual', 'page'),
  permission('neup_account.data.materialization.modify', 'for_individual', 'page'),
  permission('access.connection.view.self', 'for_individual', 'page'),
  permission('neup_account.security.recent_activities.view', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-data-page
 * ::title Data And Privacy Landing Page
 *
 * Server entry point for the account data-and-privacy hub.
 *
 * ::public
 *
 * This page gates access to the data/privacy navigation and then renders the client page that lists available privacy actions.
 *
 * ::public end
 *
 * ::private
 *
 * Personal data controls are available to the account owner and hidden from assigned users.
 *
 * ::private end
 *
 * ::end
 */
export default async function DataPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  const { personalAccountId, isSelf } = await getAccountSelectorContext(accountId);
  if (!personalAccountId) notFound();
  const permissions = isSelf ? [] : await getCurrentAccountPermission(accountId);
  const canViewPermission = (required: string[]) => isSelf || hasAnyPermission(permissions, required);
  const [canViewAppConnections, canViewActivity, canRequestDeletion, canDeactivate, canManageMaterialization] = await Promise.all([
    Promise.resolve(canViewPermission(['access.connection.view.self'])),
    Promise.resolve(canViewPermission(['neup_account.security.recent_activities.view'])),
    Promise.resolve(canViewPermission(['neup_account.data.delete_account.start'])),
    Promise.resolve(canViewPermission(['neup_account.data.deactivate_account.start'])),
    Promise.resolve(canViewPermission(['neup_account.data.materialization.modify'])),
  ]);
  return <DataAndPrivacyPage permissions={{ canViewAppConnections, canViewActivity, canRequestDeletion, canDeactivate, canManageMaterialization }} workingProfile={workingProfile || accountId} />;
}
