import type { ReactNode } from 'react';
import { DashboardLayoutServer } from './layout.server';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <DashboardLayoutServer>{children}</DashboardLayoutServer>;
}
