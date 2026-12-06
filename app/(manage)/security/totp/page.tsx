import { permission } from '@neup/logica/permission';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { SECURITY_PERMISSION_GROUPS } from '@/inapp/permissions/security-permissions';
import AuthenticatorAppPageClient from './page.client';

const pagePermissions = [
    permission('neup_account.security.totp.add', 'for_individual', 'page'),
    permission('neup_account.security.totp.remove', 'for_individual', 'page'),
];

export default async function AuthenticatorAppPage() {
    await requireAnyPermission404(SECURITY_PERMISSION_GROUPS.totp);
    return <AuthenticatorAppPageClient />;
}
