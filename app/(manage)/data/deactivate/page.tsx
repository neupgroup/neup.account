import { permission } from '@neup/logica/permission';
import { requireAnyPermission404, requirePersonalAccount404 } from '@/services/account/permission-guards';
import DeactivateAccountPage from './page.client';

const pagePermissions = [
  permission('neup_account.data.deactivate_account.start', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-data-deactivate-page
 * ::title Deactivate Account Page
 *
 * Server entry point for the account-deactivation flow.
 *
 * ::public
 *
 * This page checks deactivation access and renders the client UI for starting account deactivation.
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
export default async function DeactivateDataPage() {
  await requirePersonalAccount404();
  await requireAnyPermission404(['neup_account.data.deactivate_account.start']);
  return <DeactivateAccountPage />;
}
