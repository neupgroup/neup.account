import TemporaryAccountCleanup from './page.client';
import prisma from '@neup/core/database/prisma';

/** Render the public guest account cleanup progress page. */
export default async function DeleteTemporaryAccountsPage() {
  const remaining = await prisma.account.count({ where: { accountType: 'guest' } });
  return <TemporaryAccountCleanup initialRemaining={remaining} />;
}
