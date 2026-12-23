import type { ReactNode } from 'react';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const layoutPermissions = [
  permission('root.payment_config.view', 'for_individual', 'layout'),
  permission('root.display_images.view', 'for_individual', 'layout'),
];

export default async function SiteConfigLayout({
  children,
}: {
  children: ReactNode;
}) {
  const accountId = await getWorkingProfile();
  if (!accountId) notFound();
  await requireAnyPermission404([
    'root.payment_config.view',
    'root.display_images.view',
  ], accountId);

  return children;
}
