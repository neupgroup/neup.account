import React from 'react';
import { notFound } from 'next/navigation';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { requireIndividualAccount404 } from '@/services/account/account-type-guards';
import { getWorkingProfile } from '@/services/account/access-profile-context';

export default async function SecurityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const activeAccountId = await getWorkingProfile();
  const { personalAccountId } = await getAccountSelectorContext(activeAccountId);
  if (!personalAccountId || !activeAccountId) notFound();
  await requireIndividualAccount404(activeAccountId);
  return children;
}

