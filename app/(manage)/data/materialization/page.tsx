import { permission } from '@neup/logica/permission';
import { requireAnyPermission404, requirePersonalAccount404 } from '@/services/account/permission-guards';
import MaterializationPage from './page.client';

const pagePermissions = [
  permission('neup_account.data.materialization.view', 'for_individual', 'page'),
  permission('neup_account.data.materialization.modify', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-data-materialization-page
 * ::title Materialization Page
 *
 * Server entry point for scheduled account deletion and inactivity-based materialization settings.
 *
 * ::public
 *
 * This page checks materialization permissions and renders the client UI for viewing or updating the scheduled deletion flow.
 *
 * ::public end
 *
 * ::private
 *
 * The server page restricts these personal data settings to the account owner; the interactive behavior lives in the adjacent client page.
 *
 * ::private end
 *
 * ::end
 */
export default async function MaterializationDataPage() {
  await requirePersonalAccount404();
  await requireAnyPermission404(['neup_account.data.materialization.view']);
  return <MaterializationPage />;
}
