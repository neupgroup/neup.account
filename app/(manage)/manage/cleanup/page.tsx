import type { Metadata } from 'next';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { Ban } from 'lucide-react';
import { getExpiredGuestAccounts } from '@/services/manage/accounts/cleanup';
import { CleanupClient } from './cleanup-client';
import { formMetadata } from '@neup/core/metadata';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

export const metadata: Metadata = formMetadata({ title: 'Accounts Cleanup' });

export default async function AccountCleanupPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const { accounts, error } = await getExpiredGuestAccounts();

    return (
        <div className="grid gap-8">
            <div className="space-y-4">
                <BackButton backsTo={withWorkingProfile('/manage/accounts', workingProfile)} />
                <TitleSet level={1}
                    title="Account Cleanup"
                    subtitle="Permanently delete expired guest accounts older than the delete_after day count in @base/custom/account.guest.json."
                    titleClassName="text-2xl leading-8"
                    subtitleClassName="text-sm leading-6"
                />
            </div>

            {error ? (
                <Alert variant="destructive">
                    <Ban className="h-4 w-4" />
                    <AlertTitle>Permission Denied</AlertTitle>
                    <AlertDescription>
                        You do not have permission to perform account cleanup.
                    </AlertDescription>
                </Alert>
            ) : (
                <CleanupClient initialAccounts={accounts} />
            )}
        </div>
    );
}
