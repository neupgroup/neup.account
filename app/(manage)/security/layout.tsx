import React from 'react';
import { notFound } from 'next/navigation';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { requireIndividualAccount404 } from '@/services/account/account-type-guards';

export default async function SecurityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { personalAccountId, activeAccountId } = await getAccountSelectorContext();
  if (!personalAccountId || !activeAccountId) notFound();
  if (activeAccountId === personalAccountId) await requireIndividualAccount404(personalAccountId);
  return children;
}

