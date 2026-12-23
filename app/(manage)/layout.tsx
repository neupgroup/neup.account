import type { ReactNode } from 'react';
import { getUrlParam } from '@neup/core/helpers/link/url';
import { DashboardLayoutServer } from './layout.server';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const requestedWorkingProfile = (await getUrlParam('workingProfile')) ?? undefined;
  return <DashboardLayoutServer requestedWorkingProfile={requestedWorkingProfile}>{children}</DashboardLayoutServer>;
}
