'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DashboardNav } from '@/components/dashboard-nav';
import { AuthProxy } from '@/components/auth/auth-proxy';
import { useSession } from '@/inapp/auth/session-context';
import { NeupIdLogo } from '@/components/neupid-logo';
import { getWorkingProfileSummary, type WorkingProfileSummary } from '@/components/working-profile-summary';
import { HeaderAddSidebarFullScreenV1 } from '@neup/components/layout/header.addSidebar.fullScreen.v1';

// Resolve the active working account once so the header and sidebar show the same profile.
function DashboardFullScreenShell({
  children,
  initialWorkingProfile,
  initialProfile,
  initialPermissions,
  initialPersonalAccountId,
  initialIsManaging,
}: {
  children: ReactNode;
  initialWorkingProfile: WorkingProfileSummary | null;
  initialProfile: { neupIdPrimary: string | null; nameDisplay: string | null; displayImage: string | null; accountType: string | null } | null;
  initialPermissions: string[] | null;
  initialPersonalAccountId: string | null;
  initialIsManaging: boolean;
}) {
  const { profile, permissions, personalAccountId, isManaging, loading: sessionLoading } = useSession();
  const searchParams = useSearchParams();
  const requestedWorkingProfile = searchParams.get('workingProfile')?.trim() || null;
  const effectivePersonalAccountId = personalAccountId ?? initialPersonalAccountId;
  const hasDifferentWorkingProfile = Boolean(
    requestedWorkingProfile && requestedWorkingProfile !== effectivePersonalAccountId,
  );
  const [workingProfile, setWorkingProfile] = useState<WorkingProfileSummary | null>(initialWorkingProfile);

  useEffect(() => {
    let isMounted = true;

    if (!hasDifferentWorkingProfile || !requestedWorkingProfile) {
      setWorkingProfile(null);
      return () => { isMounted = false; };
    }

    if (initialWorkingProfile?.accountId === requestedWorkingProfile) {
      setWorkingProfile(initialWorkingProfile);
      return () => { isMounted = false; };
    }

    setWorkingProfile(null);
    getWorkingProfileSummary(requestedWorkingProfile)
      .then((summary) => {
        if (isMounted) setWorkingProfile(summary);
      })
      .catch(() => {
        if (isMounted) setWorkingProfile(null);
      });

    return () => { isMounted = false; };
  }, [hasDifferentWorkingProfile, requestedWorkingProfile, initialWorkingProfile]);

  const workingProfileIsResolved = workingProfile?.accountId === requestedWorkingProfile;
  const activeProfile = hasDifferentWorkingProfile
    ? workingProfileIsResolved && workingProfile ? {
        displayName: workingProfile.nameDisplay,
        displayImage: workingProfile.displayImage,
        neupId: workingProfile.neupIdPrimary,
      } : null
    : {
        displayName: profile?.nameDisplay ?? profile?.displayName ?? initialProfile?.nameDisplay ?? null,
        displayImage: profile?.accountPhoto ?? initialProfile?.displayImage ?? null,
        neupId: profile?.neupIdPrimary ?? profile?.neupId ?? initialProfile?.neupIdPrimary ?? null,
      };
  const activePermissions = hasDifferentWorkingProfile
    ? workingProfileIsResolved && workingProfile ? workingProfile.permissions : null
    : permissions ?? initialPermissions;
  const activeAccountLoading = hasDifferentWorkingProfile && !activeProfile;
  const activeIsManaging = hasDifferentWorkingProfile || (sessionLoading ? initialIsManaging : isManaging);
  const activeProfileHref = requestedWorkingProfile
    ? `/profile?workingProfile=${encodeURIComponent(requestedWorkingProfile)}`
    : '/profile';

  return (
    <HeaderAddSidebarFullScreenV1
      brand={<NeupIdLogo iconHref="/home" textHref="/home" />}
      profileHref={activeProfileHref}
      profile={{
        displayName: activeProfile?.displayName ?? null,
        displayImage: activeProfile?.displayImage ?? null,
        neupId: activeProfile?.neupId ?? null,
      }}
      navigation={(
        <DashboardNav
          activeProfile={activeProfile}
          activePermissions={activePermissions}
          activeAccountLoading={activeAccountLoading}
          activeIsManaging={activeIsManaging}
        />
      )}
    >
      {children}
    </HeaderAddSidebarFullScreenV1>
  );
}

// Render the authenticated dashboard shell with a fixed shared sidebar layout.
export function DashboardLayoutClient({
  children,
  initialWorkingProfile,
  initialProfile,
  initialPermissions,
  initialPersonalAccountId,
  initialIsManaging,
}: {
  children: ReactNode;
  initialWorkingProfile: WorkingProfileSummary | null;
  initialProfile: { neupIdPrimary: string | null; nameDisplay: string | null; displayImage: string | null; accountType: string | null } | null;
  initialPermissions: string[] | null;
  initialPersonalAccountId: string | null;
  initialIsManaging: boolean;
}) {
  return (
    <AuthProxy>
      <DashboardFullScreenShell
        initialWorkingProfile={initialWorkingProfile}
        initialProfile={initialProfile}
        initialPermissions={initialPermissions}
        initialPersonalAccountId={initialPersonalAccountId}
        initialIsManaging={initialIsManaging}
      >{children}</DashboardFullScreenShell>
    </AuthProxy>
  );
}
