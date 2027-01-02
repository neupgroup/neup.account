"use server";

import prisma from "@neup/core/database/prisma";
import { logError } from "@/services/error-logger";
import { getPersonalAccountId } from "@/services/account/verify";
import { revalidatePath } from "next/cache";
import { cleanupExpiredAccessModel } from "@/services/access-model";
import { logActivity } from "@/services/activity/log";
import { activityAction } from "@/services/activity/format";

/** Checks explicit asset access or elevated membership in the asset's parent group. */
async function canSwitchToManagedAccount(
  memberAccountId: string,
  targetAccountId: string,
): Promise<boolean> {
  const grant = await prisma.accessAccount.findFirst({
    where: {
      memberAccountId,
      assetAccountId: targetAccountId,
    },
    select: { id: true },
  });
  if (grant) return true;

  const assets = await prisma.asset.findMany({
    where: { childAccountId: targetAccountId, status: "active" },
    select: { parentAccountId: true },
  });
  const parentAccountIds = Array.from(
    new Set(assets.map((asset) => asset.parentAccountId)),
  );
  if (parentAccountIds.length === 0) return false;

  const membership = await prisma.member.findFirst({
    where: {
      parentAccountId: { in: parentAccountIds },
      accountId: memberAccountId,
      status: "active",
      role: { in: ["manager", "owner", "guardian"] },
    },
    select: { id: true },
  });
  return Boolean(membership);
}

/**
 * Validates access to any account the current user has been granted access to.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToAccount(
  targetAccountId: string,
): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId)
    return { success: false, error: "Not authenticated." };

  try {
    await cleanupExpiredAccessModel();

    if (
      !(await canSwitchToManagedAccount(personalAccountId, targetAccountId))
    ) {
      return { success: false, error: "No access found for this account." };
    }

    await logActivity(
      personalAccountId,
      activityAction.accountSwitch(),
      "Success",
      undefined,
      personalAccountId,
      undefined,
      [{ targetAccountId }],
    );
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    await logError("auth", error, `switchToAccount:${targetAccountId}`);
    return { success: false, error: "Failed to switch account." };
  }
}

/**
 * Validates access to a brand account owned by the current user.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToBrand(
  brandId: string,
): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId)
    return { success: false, error: "Not authenticated." };

  try {
    await cleanupExpiredAccessModel();

    const brand = await prisma.account.findFirst({
      where: { id: brandId, accountType: "brand" },
      select: { id: true },
    });
    if (
      !brand ||
      !(await canSwitchToManagedAccount(personalAccountId, brandId))
    ) {
      return { success: false, error: "Account not found or not accessible." };
    }

    await logActivity(
      personalAccountId,
      activityAction.accountSwitch(),
      "Success",
      undefined,
      personalAccountId,
      undefined,
      [{ targetAccountId: brandId }],
    );
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    await logError("auth", error, `switchToBrand:${brandId}`);
    return { success: false, error: "Failed to switch to brand account." };
  }
}

/**
 * Validates access to a dependent account owned by the current user.
 * Selected-account state is URL-driven on the client.
 */
export async function switchToDependent(
  dependentId: string,
): Promise<{ success: boolean; error?: string }> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId)
    return { success: false, error: "Not authenticated." };

  try {
    await cleanupExpiredAccessModel();

    const dependent = await prisma.account.findFirst({
      where: { id: dependentId, accountType: "dependent" },
      select: { id: true },
    });
    if (
      !dependent ||
      !(await canSwitchToManagedAccount(personalAccountId, dependentId))
    ) {
      return {
        success: false,
        error: "Dependent account not found or not accessible.",
      };
    }

    await logActivity(
      personalAccountId,
      activityAction.accountSwitch(),
      "Success",
      undefined,
      personalAccountId,
      undefined,
      [{ targetAccountId: dependentId }],
    );
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    await logError("auth", error, `switchToDependent:${dependentId}`);
    return { success: false, error: "Failed to switch to dependent account." };
  }
}

/**
 * Selected-account state is URL-driven on the client.
 */
export async function switchToPersonal(): Promise<void> {
  revalidatePath("/");
}
