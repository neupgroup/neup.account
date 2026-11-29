'use client';

import type { ReactNode } from 'react';
import { DashboardNav } from '@/components/dashboard-nav';
import { AuthProxy } from '@/components/auth/auth-proxy';
import { HeaderV1 } from '@/components/layout/header.v1';
import { SidebarV1 } from '@neup/components/layout/sidebar.v1';

// Render the authenticated dashboard shell with a fixed shared sidebar layout.
export function DashboardLayoutClient({ children }: { children: ReactNode }) {
  return (
    <AuthProxy>
      <HeaderV1 showUserNavOnAuth />
      <SidebarV1 sidebar={<DashboardNav />}>
        {children}
      </SidebarV1>
    </AuthProxy>
  );
}
