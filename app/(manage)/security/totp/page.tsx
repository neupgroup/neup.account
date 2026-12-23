import { permission } from '@neup/logica/permission';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { SECURITY_PERMISSION_GROUPS } from '@/inapp/permissions/security-permissions';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';
import AuthenticatorAppPageClient from './page.client';

const pagePermissions = [
    permission('neup_account.security.totp.add', 'for_individual', 'page'),
    permission('neup_account.security.totp.remove', 'for_individual', 'page'),
];

export default async function AuthenticatorAppPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) notFound();
    await requireAnyPermission404(SECURITY_PERMISSION_GROUPS.totp, accountId);
    return <AuthenticatorAppPageClient workingProfile={workingProfile || accountId} />;
}
