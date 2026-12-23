import type { ReactNode } from 'react';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const layoutPermissions = [
  permission('requests.root_approval.view', 'for_individual', 'layout'),
];

export default async function RequestsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const accountId = await getWorkingProfile();
  if (!accountId) notFound();
  await requireAnyPermission404(['requests.root_approval.view'], accountId);

  return children;
}
