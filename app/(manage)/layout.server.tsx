import type { ReactNode } from 'react';
import { authenticateAppSession } from '@/services/auth/sessionCheck';
import { getUserProfile, getGrantedAccountPermission, getAccountPermission } from '@/services/user';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import type { WorkingProfileSummary } from '@/components/working-profile-summary';
import { DashboardLayoutClient } from './layout.client';

// Resolve the initial active account before rendering the interactive dashboard shell.
export async function DashboardLayoutServer({ children, requestedWorkingProfile }: { children: ReactNode; requestedWorkingProfile?: string }) {
  const session = await authenticateAppSession();
  const { activeAccountId, personalAccountId, isManagingOtherAccount } = await getAccountSelectorContext(
    requestedWorkingProfile,
    session.accountId,
  );
  let initialWorkingProfile: WorkingProfileSummary | null = null;

  if (activeAccountId && personalAccountId && activeAccountId !== personalAccountId) {
    const [profile, permissions] = await Promise.all([
      getUserProfile(activeAccountId),
      isManagingOtherAccount
        ? getGrantedAccountPermission(personalAccountId, activeAccountId)
        : getAccountPermission(activeAccountId),
    ]);

    if (profile) {
      initialWorkingProfile = {
        accountId: activeAccountId,
        neupIdPrimary: profile.neupIdPrimary ?? null,
        nameDisplay: profile.nameDisplay ?? profile.displayName ?? null,
        displayImage: profile.accountPhoto ?? null,
        accountType: profile.accountType ?? null,
        permissions,
      };
    }
  }

  return <DashboardLayoutClient initialWorkingProfile={initialWorkingProfile}>{children}</DashboardLayoutClient>;
}
