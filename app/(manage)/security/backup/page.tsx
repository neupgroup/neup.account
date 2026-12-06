import { permission } from '@neup/logica/permission';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { SECURITY_PERMISSION_GROUPS } from '@/inapp/permissions/security-permissions';
import BackupCodesPageClient from './page.client';

const pagePermissions = [
    permission('neup_account.security.backup_codes.view', 'for_individual', 'page'),
    permission('neup_account.security.backup_codes.create', 'for_individual', 'page'),
];

export default async function BackupCodesPage() {
    await requireAnyPermission404(SECURITY_PERMISSION_GROUPS.backup);
    return <BackupCodesPageClient />;
}
