'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@neup/core/database/prisma';
import { getPersonalAccountId } from '@/services/account/verify';

/** Creates a portfolio and makes the signed-in account its active owner. */
export async function createPortfolio(input: { name: string }) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false as const, error: 'Sign in to create a portfolio.' };

  const name = input.name.trim();
  if (!name) return { success: false as const, error: 'Enter a portfolio name.' };
  if (name.length > 120) return { success: false as const, error: 'Portfolio names must be 120 characters or fewer.' };

  const portfolio = await prisma.$transaction(async (transaction) => {
    const created = await transaction.portfolio.create({
      data: {
        name,
        accountId: null,
        members: {
          create: {
            childAccountId: accountId,
            status: 'active',
            details: {},
            role: 'owner',
            addedOn: new Date(),
          },
        },
      },
      select: { id: true },
    });
    return created;
  });

  revalidatePath('/access/portfolios');
  return { success: true as const, id: portfolio.id };
}
