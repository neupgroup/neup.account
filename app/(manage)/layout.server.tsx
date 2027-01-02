import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getActiveSession } from '@/services/account/verify';
import { getUserProfile, getGrantedAccountPermission, getAccountPermission } from '@/services/user';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import type { WorkingProfileSummary } from '@/components/working-profile-summary';
import { DashboardLayoutClient } from './layout.client';

// Resolve the initial active account before rendering the interactive dashboard shell.
export async function DashboardLayoutServer({ children, requestedWorkingProfile }: { children: ReactNode; requestedWorkingProfile?: string }) {
  const session = await getActiveSession();
  if (!session) redirect('/auth/start');
  const { activeAccountId, personalAccountId, isManagingOtherAccount } = await getAccountSelectorContext(
    requestedWorkingProfile,
    session.accountId,
  );
  let initialWorkingProfile: WorkingProfileSummary | null = null;
  let initialProfile: Omit<WorkingProfileSummary, 'permissions' | 'accountId'> | null = null;
  let initialPermissions: string[] | null = null;

  if (activeAccountId && personalAccountId) {
    const [profile, permissions] = await Promise.all([
      getUserProfile(activeAccountId),
      isManagingOtherAccount
        ? getGrantedAccountPermission(personalAccountId, activeAccountId)
        : getAccountPermission(activeAccountId),
    ]);

    if (profile) {
      initialProfile = {
        neupIdPrimary: profile.neupIdPrimary ?? null,
        nameDisplay: profile.nameDisplay ?? profile.displayName ?? null,
        displayImage: profile.accountPhoto ?? null,
        accountType: profile.accountType ?? null,
      };
      initialPermissions = permissions;
      if (isManagingOtherAccount) {
        initialWorkingProfile = { accountId: activeAccountId, ...initialProfile, permissions };
      }
    }
  }

  return <DashboardLayoutClient
    initialWorkingProfile={initialWorkingProfile}
    initialProfile={initialProfile}
    initialPermissions={initialPermissions}
    initialPersonalAccountId={personalAccountId}
    initialIsManaging={isManagingOtherAccount}
  >{children}</DashboardLayoutClient>;
}
