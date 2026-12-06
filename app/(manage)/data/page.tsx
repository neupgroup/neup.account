import { permission } from '@neup/logica/permission';
import { requirePersonalAccount404 } from '@/services/account/permission-guards';
import DataAndPrivacyPage from './page.client';

const pagePermissions = [
  permission('neup_account.data.agreed_terms.view', 'for_individual', 'page'),
  permission('neup_account.data.delete_account.start', 'for_individual', 'page'),
  permission('neup_account.data.deactivate_account.start', 'for_individual', 'page'),
  permission('neup_account.data.materialization.view', 'for_individual', 'page'),
  permission('neup_account.data.materialization.modify', 'for_individual', 'page'),
  permission('access.connection.view.self', 'for_individual', 'page'),
  permission('access.application.view.self', 'for_individual', 'page'),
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
export default async function DataPage() {
  await requirePersonalAccount404();
  return <DataAndPrivacyPage />;
}
