"use server";

import { permission } from "@neup/logica/permission";
import { z } from "zod";
import { logActivity } from "@/services/activity/log";
import { logError } from "@/services/error-logger";
import prisma from "@neup/core/database/prisma";
import bcrypt from "bcryptjs";
import { getActiveAccountId } from "@/services/account/verify";
import { logoutActiveSession } from "@/services/account/logout";
import {
  requireAnyPermission404,
  requirePersonalAccount404,
} from "@/services/account/permission-guards";

const formSchema = z.object({
  password: z
    .string()
    .min(1, "Password is required to deactivate your account."),
});

const servicePermissions = [
  permission(
    "neup_account.data.deactivate_account.start",
    "for_individual",
    "service",
  ),
];

/**
 * Function deactivateAccount.
 */
export async function deactivateAccount(
  data: z.infer<typeof formSchema>,
  geolocation?: string,
): Promise<{ success: boolean; error?: string }> {
  await requirePersonalAccount404();
  await requireAnyPermission404(["neup_account.data.deactivate_account.start"]);

  const accountId = await getActiveAccountId();
  if (!accountId) {
    return { success: false, error: "User not authenticated." };
  }

  const validation = formSchema.safeParse(data);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.flatten().fieldErrors.password?.[0],
    };
  }
  const { password } = validation.data;

  try {
    const authData = await prisma.authnMethod.findFirst({
      where: {
        accountId,
        type: "password",
        order: "primary",
        status: "active",
      },
      select: { value: true },
    });

    if (!authData) {
      await logActivity(
        accountId,
        "Deactivation Failed",
        "Failed",
        undefined,
        undefined,
        geolocation,
      );
      return { success: false, error: "Authentication data not found." };
    }
    const isMatch = await bcrypt.compare(password, authData.value);
    if (!isMatch) {
      await logActivity(
        accountId,
        "Deactivation Failed",
        "Failed",
        undefined,
        undefined,
        geolocation,
      );
      return {
        success: false,
        error: "The password you entered is incorrect.",
      };
    }

    // In a real application, you would set a 'deactivated' flag on the user's account.
    await prisma.account.update({
      where: { id: accountId },
      data: { status: "deactivated" },
    });
    await logActivity(
      accountId,
      "Account Deactivated",
      "Success",
      undefined,
      undefined,
      geolocation,
    );

    // The most important part of deactivation is ending the current session.
    await logoutActiveSession();

    console.log(
      `Account deactivated for accountId: ${accountId}. User has been logged out.`,
    );
    return { success: true };
  } catch (error) {
    await logError("database", error, `deactivateAccount: ${accountId}`);
    return { success: false, error: "An unexpected error occurred." };
  }
}
