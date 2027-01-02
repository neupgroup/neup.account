import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';
import { getValidatedStoredAccounts } from '@/services/account/session';
import { extractGenderFromDetails, resolveDisplayImage } from '@/inapp/display-image';
import { getAuthenticatesToTarget } from '@/inapp/auth/callbacks';

/**
 * Function getAuthStartPageData.
 */
export async function getAuthStartPageData(input: { application?: string; authenticatesTo?: string }) {
  const [validatedAccounts, activeSession] = await Promise.all([
    getValidatedStoredAccounts(),
    getActiveSession(),
  ]);
  // Guest accounts cannot sign in and should not appear in the account chooser.
  let accounts = validatedAccounts.filter((account) => !account.guest);
  const appId = input.application;
  const authenticatesTo = input.authenticatesTo;

  try {
    const uniqueIds = Array.from(new Set(accounts.map((account) => account.aid).filter(Boolean)));
    if (uniqueIds.length > 0) {
      const existing = await prisma.account.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          displayName: true,
          displayImage: true,
          details: true,
          accountType: true,
          individualProfile: {
            select: {
              details: true,
            },
          },
        },
      });
      const existingMap = new Map(existing.map((entry) => [entry.id, entry]));
      accounts = accounts
        .filter((account) => existingMap.has(account.aid))
        .map((account) => {
          const row = existingMap.get(account.aid);
          return {
            ...account,
            displayName: row?.displayName || account.displayName,
            displayPhoto: row
              ? resolveDisplayImage({
                  displayImage: row.displayImage,
                  accountType: row.accountType,
                  gender: extractGenderFromDetails({
                    accountDetails: row.details,
                    individualDetails: row.individualProfile?.details,
                  }),
                })
              : account.displayPhoto,
          };
        });
    }
  } catch {
    // If the database is unavailable, fall back to showing the stored accounts.
  }

  const application = appId
    ? await prisma.application.findUnique({
        where: { id: appId },
        select: { name: true, party: true },
      })
    : null;

  let firstPartyAppRedirectUrl: string | null = null;

  if (application?.party === 0 && appId && authenticatesTo) {
    try {
      const callbackTarget = getAuthenticatesToTarget(authenticatesTo);
      new URL(callbackTarget);

      const authenticatesToRecord = await prisma.applicationBridge.findFirst({
        where: {
          appId,
          type: 'authenticatesTo',
          value: callbackTarget,
        },
        select: { id: true },
      });

      if (authenticatesToRecord) {
        firstPartyAppRedirectUrl = callbackTarget;
      }
    } catch {
      firstPartyAppRedirectUrl = null;
    }
  }

  return {
    accounts,
    hasActiveSession: Boolean(activeSession),
    appName: application?.name,
    firstPartyAppRedirectUrl,
  };
}
