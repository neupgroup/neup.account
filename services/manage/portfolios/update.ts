'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@neup/core/database/prisma';
import { getPersonalAccountId } from '@/services/account/verify';

/** Updates a portfolio name when the signed-in account is its active owner. */
export async function updatePortfolio(input: { portfolioId: string; name: string }) {
  const accountId = await getPersonalAccountId();
  if (!accountId) return { success: false as const, error: 'Sign in to edit this portfolio.' };

  const name = input.name.trim();
  if (!name) return { success: false as const, error: 'Enter a portfolio name.' };
  if (name.length > 120) return { success: false as const, error: 'Portfolio names must be 120 characters or fewer.' };

  const membership = await prisma.member.findFirst({
    where: { parentPortfolioId: input.portfolioId, childAccountId: accountId, status: 'active', role: 'owner' },
    select: { id: true },
  });
  if (!membership) return { success: false as const, error: 'Only an active portfolio owner can edit its details.' };

  await prisma.portfolio.update({ where: { id: input.portfolioId }, data: { name } });
  revalidatePath('/access/portfolios');
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}`);
  revalidatePath(`/access/portfolios/${encodeURIComponent(input.portfolioId)}/edit`);
  return { success: true as const };
}
