import type { ReactNode } from 'react';
import { authenticateAppSession } from '@/services/auth/sessionCheck';
import { DashboardLayoutClient } from './layout.client';

// Verify the server session before rendering the interactive dashboard shell.
export async function DashboardLayoutServer({ children }: { children: ReactNode }) {
  await authenticateAppSession();
  return <DashboardLayoutClient>{children}</DashboardLayoutClient>;
}
