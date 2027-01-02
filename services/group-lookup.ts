import prisma from "@neup/core/database/prisma";

/** Finds an account's first directly administered group for legacy account-scoped callers. */
export async function getGroupIdForAccount(
  accountId: string,
): Promise<string | null> {
  const selfMembership = await prisma.member.findFirst({
    where: {
      accountId,
      status: "active",
      role: "self",
    },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentAccountId: true },
  });
  if (selfMembership) return selfMembership.parentAccountId;

  const dependentMembership = await prisma.member.findFirst({
    where: {
      accountId,
      status: "active",
      role: { in: ["dependent", "ownerDependent"] },
    },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentAccountId: true },
  });
  if (dependentMembership) return dependentMembership.parentAccountId;

  const asset = await prisma.asset.findFirst({
    where: { childAccountId: accountId },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentAccountId: true },
  });
  if (asset) return asset.parentAccountId;

  const administeredMembership = await prisma.member.findFirst({
    where: { accountId, status: "active", role: { in: ["owner", "guardian"] } },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentAccountId: true },
  });
  return administeredMembership?.parentAccountId ?? null;
}
