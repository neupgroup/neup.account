import type { ReactNode } from 'react';
import { requireValidSession } from '@/services/account/guard';
import { DashboardLayoutClient } from './layout.client';

// Verify the server session before rendering the interactive dashboard shell.
export async function DashboardLayoutServer({ children }: { children: ReactNode }) {
  await requireValidSession({ redirectTo: '/auth/start' });
  return <DashboardLayoutClient>{children}</DashboardLayoutClient>;
}
