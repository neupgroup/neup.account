import prisma from "@neup/core/database/prisma";
import { getActiveSession } from "@/services/account/verify";

export type SignAccountChoice = {
  id: string;
  name: string;
  image: string | null;
  role: string;
};

/** Returns account profiles available for the signed-in user to authorize. */
export async function getSignAccountChoices() {
  const session = await getActiveSession();
  if (!session) return { signedIn: false, choices: [] as SignAccountChoice[] };

  const memberships = await prisma.member.findMany({
    where: { accountId: session.accountId, status: "active" },
    select: { parentAccountId: true, role: true },
  });
  const groupIds = memberships.map((membership) => membership.parentAccountId);
  const elevatedGroupIds = memberships
    .filter((membership) =>
      ["owner", "manager", "guardian", "administrator"].includes(
        membership.role,
      ),
    )
    .map((membership) => membership.parentAccountId);
  const [grantedAccounts, groupAssets, ownAccount] = await Promise.all([
    prisma.accessAccount.findMany({
      where: {
        parentId: { in: groupIds },
        memberAccountId: session.accountId,
        OR: [{ isTemporary: null }, { isTemporary: { gt: new Date() } }],
      },
      select: {
        assetAccount: {
          select: { id: true, displayName: true, displayImage: true },
        },
        role: true,
      },
    }),
    prisma.asset.findMany({
      where: {
        parentAccountId: { in: elevatedGroupIds },
        status: "active",
        childAccountId: { not: null },
      },
      select: {
        childAccount: {
          select: { id: true, displayName: true, displayImage: true },
        },
      },
    }),
    prisma.account.findUnique({
      where: { id: session.accountId },
      select: { id: true, displayName: true, displayImage: true },
    }),
  ]);

  const choices = new Map<string, SignAccountChoice>();
  if (ownAccount)
    choices.set(ownAccount.id, {
      id: ownAccount.id,
      name: ownAccount.displayName || "My account",
      image: ownAccount.displayImage,
      role: "self",
    });
  for (const grant of grantedAccounts)
    choices.set(grant.assetAccount.id, {
      id: grant.assetAccount.id,
      name: grant.assetAccount.displayName || "Account",
      image: grant.assetAccount.displayImage,
      role: grant.role,
    });
  for (const asset of groupAssets) {
    const account = asset.childAccount;
    if (!account) continue;
    choices.set(account.id, {
      id: account.id,
      name: account.displayName || "Account",
      image: account.displayImage,
      role: "group manager",
    });
  }

  return { signedIn: true, choices: [...choices.values()] };
}
