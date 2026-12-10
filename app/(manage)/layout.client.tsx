'use client';

import type { ReactNode } from 'react';
import { DashboardNav } from '@/components/dashboard-nav';
import { AuthProxy } from '@/components/auth/auth-proxy';
import { useSession } from '@/inapp/auth/session-context';
import { NeupIdLogo } from '@/components/neupid-logo';
import { HeaderAddSidebarFullScreenV1 } from '@neup/components/layout/header.addSidebar.fullScreen.v1';

// Read the current app session and pass its display fields into the shared full-screen shell.
function DashboardFullScreenShell({ children }: { children: ReactNode }) {
  const { profile } = useSession();

  return (
    <HeaderAddSidebarFullScreenV1
      brand={<NeupIdLogo iconHref="/home" textHref="/home" />}
      profileHref="/profile"
      profile={{
        displayName: profile?.nameDisplay ?? profile?.displayName ?? null,
        displayImage: profile?.accountPhoto ?? null,
        neupId: profile?.neupIdPrimary ?? profile?.neupId ?? null,
      }}
      navigation={<DashboardNav />}
    >
      {children}
    </HeaderAddSidebarFullScreenV1>
  );
}

// Render the authenticated dashboard shell with a fixed shared sidebar layout.
export function DashboardLayoutClient({ children }: { children: ReactNode }) {
  return (
    <AuthProxy>
      <DashboardFullScreenShell>{children}</DashboardFullScreenShell>
    </AuthProxy>
  );
}
