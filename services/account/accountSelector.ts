'use server';

import prisma from '@neup/core/database/prisma';
import { getSessionCookies } from '@/services/auth/session-cookies';
import { getUrlParam } from '@neup/core/helpers/link/url';

export type AccountSelectorContext = {
  personalAccountId: string | null;
  activeAccountId: string | null;
  requestedSelectedAccountId: string | null;
  isSelf: boolean;
  isManagingOtherAccount: boolean;
};

async function resolveRequestedSelectedAccountId(
  selectedAccountId?: string | null,
): Promise<string | null> {
  return getUrlParam('workingProfile', selectedAccountId);
}

async function canManageSelectedAccount(
  personalAccountId: string,
  requestedAccountId: string,
): Promise<boolean> {
  if (requestedAccountId === personalAccountId) {
    return true;
  }

  const grant = await prisma.access.findFirst({
    where: {
      memberAccountId: personalAccountId,
      status: 'active',
      OR: [
        { parentAccountId: requestedAccountId },
        { assetAccountId: requestedAccountId },
      ],
      role: {
        appId: 'neup.account',
      },
    },
    select: { id: true },
  });

  return Boolean(grant);
}

export async function getAccountSelectorContext(
  selectedAccountId?: string | null,
  authenticatedAccountId?: string | null,
): Promise<AccountSelectorContext> {
  const [{ accountId: cookieAccountId }, requestedSelectedAccountId] = await Promise.all([
    authenticatedAccountId ? Promise.resolve({ accountId: authenticatedAccountId }) : getSessionCookies(),
    resolveRequestedSelectedAccountId(selectedAccountId),
  ]);
  const personalAccountId = authenticatedAccountId || cookieAccountId || null;

  if (!personalAccountId) {
    return {
      personalAccountId: null,
      activeAccountId: null,
      requestedSelectedAccountId,
      isSelf: false,
      isManagingOtherAccount: false,
    };
  }

  let activeAccountId = personalAccountId;

  if (
    requestedSelectedAccountId &&
    (await canManageSelectedAccount(personalAccountId, requestedSelectedAccountId))
  ) {
    activeAccountId = requestedSelectedAccountId;
  }

  const isSelf = activeAccountId === personalAccountId;

  return {
    personalAccountId,
    activeAccountId,
    requestedSelectedAccountId,
    isSelf,
    isManagingOtherAccount: !isSelf,
  };
}
