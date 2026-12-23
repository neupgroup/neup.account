
import { permission } from '@neup/logica/permission';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card";
import { getRecoveryAccounts } from "@/services/security/account";
import { RecoveryAccountManager } from "./recovery-account-manager";
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { SECURITY_PERMISSION_GROUPS } from '@/inapp/permissions/security-permissions';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
    permission('neup_account.security.recovery_accounts.view', 'for_individual', 'page'),
    permission('neup_account.security.recovery_accounts.add', 'for_individual', 'page'),
    permission('neup_account.security.recovery_accounts.remove', 'for_individual', 'page'),
];

export default async function RecoveryAccountPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) notFound();
    await requireAnyPermission404(SECURITY_PERMISSION_GROUPS.recoveryAccounts, accountId);
    const initialAccounts = await getRecoveryAccounts();

    return (
        <div className="grid gap-8">
            <BackButton backsTo={withWorkingProfile("/manage/security", workingProfile || accountId)} />
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Recovery Accounts</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    Designate other NeupID accounts that can help you recover access if you get locked out.
                </p>
            </div>
            
            <div className="space-y-2">
                <TitleSet level={2}
                    title="Manage Recovery Accounts"
                    subtitle="You can add up to 5 trusted accounts. These people can help you get back into your account if you forget your password or it's compromised."
                    titleClassName="text-lg leading-7"
                    subtitleClassName="text-sm leading-6"
                />
                <Card>
                    <CardContent className="p-6">
                         <div className="mb-6 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                            <h3 className="font-bold text-lg leading-7">Important Security Warning</h3>
                            <p className="mt-1 text-sm leading-6">
                               If a recovery contact reports that your account is compromised, your account will be <span className="font-bold">immediately locked</span> to prevent further unauthorized access. You will then need to go through a verification process to regain access.
                            </p>
                        </div>
                        <RecoveryAccountManager initialAccounts={initialAccounts} workingProfile={workingProfile || accountId} />
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
