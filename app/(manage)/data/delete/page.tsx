import { requireAnyPermission404, requirePersonalAccount404 } from '@/services/account/permission-guards';
import DeleteAccountPage from './page.client';
import { permission } from '@neup/logica/permission';

const pagePermissions = [
  permission('neup_account.data.delete_account.start', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-data-delete-page
 * ::title Delete Account Page
 *
 * Server entry point for the account deletion flow.
 *
 * ::public
 *
 * This page checks delete-account access and renders the client UI for starting permanent account deletion.
 *
 * ::public end
 *
 * ::private
 *
 * The personal account guard hides this flow from assigned users.
 *
 * ::private end
 *
 * ::end
 */
export default async function DeleteDataPage() {
  await requirePersonalAccount404();
  await requireAnyPermission404(['neup_account.data.delete_account.start']);
  return <DeleteAccountPage />;
}
