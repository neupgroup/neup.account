"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { validateNeupId } from "@/services/user";
import { getAuthRequest, extendAuthRequest } from "./auth-request";
import { getAuthTimeoutError } from "./timeout";
import prisma from "@neup/core/database/prisma";
import { verifyPassword } from "./password";
import { makeSessionFromRequest } from "@/services/account/makeSession";

const neupIdSchema = z.object({
  neupId: z.string().min(1, "NeupID is required."),
  authRequestId: z.string(),
});

const passwordSchema = z.object({
  password: z.string().min(1, "Password is required."),
  authRequestId: z.string(),
});

/**
 * Type SigninRequestData.
 */
type SigninRequestData = {
  neupId?: string;
  isPendingDeletion?: boolean;
};

// Read the managed account security flag without assuming a JSON object shape.
function accountRequiresPasswordChange(details: unknown): boolean {
  if (!details || typeof details !== "object" || Array.isArray(details))
    return false;
  const security = (details as Record<string, unknown>).security;
  return Boolean(
    security &&
    typeof security === "object" &&
    !Array.isArray(security) &&
    (security as Record<string, unknown>).requirePasswordChangeAtNextSignIn ===
      true,
  );
}

/**
 * Function submitNeupId.
 */
export async function submitNeupId(data: z.infer<typeof neupIdSchema>) {
  const validation = neupIdSchema.safeParse(data);
  if (!validation.success) {
    return { success: false, error: "Invalid input." };
  }

  const { neupId, authRequestId } = validation.data;
  const lowerCaseNeupId = neupId.toLowerCase();

  const request = await getAuthRequest(authRequestId, {
    expectedType: "signin",
  });
  if (!request) {
    return { success: false, error: getAuthTimeoutError("signin") };
  }

  const validationResult = await validateNeupId(lowerCaseNeupId);
  if (
    !validationResult.success &&
    validationResult.error !== "pending_deletion"
  ) {
    return {
      success: false,
      error: validationResult.error || "Invalid NeupID.",
    };
  }

  const neupIdRecord = await prisma.neupId.findUnique({
    where: { id: lowerCaseNeupId },
  });
  const accountId = neupIdRecord?.accountId;

  if (!accountId) {
    return { success: false, error: "Account mapping is missing." };
  }

  // Guest accounts cannot sign in — they have no neupId by design,
  // but guard explicitly in case of data inconsistency.
  const accountCheck = await prisma.account.findUnique({
    where: { id: accountId },
    select: { accountType: true },
  });
  if (accountCheck?.accountType === "guest") {
    return { success: false, error: "Invalid NeupID." };
  }

  const currentData = (request.data.data as SigninRequestData) || {};

  await prisma.authnRequest.update({
    where: { id: request.id },
    data: {
      data: {
        ...currentData,
        neupId: lowerCaseNeupId,
        isPendingDeletion: validationResult.error === "pending_deletion",
      },
      accountId: accountId,
      status: "pending_password",
    },
  });

  await extendAuthRequest(request.id);

  const { getUserProfile, getUserContacts } = await import("@/services/user");
  const profile = await getUserProfile(accountId);
  const contacts = await getUserContacts(accountId);

  return {
    success: true,
    userInfo: {
      neupId: lowerCaseNeupId,
      firstName: profile?.nameFirst || "",
      middleName: profile?.nameMiddle || "",
      lastName: profile?.nameLast || "",
      phoneNumber: contacts.primaryPhone || "",
    },
  };
}

/**
 * Function submitPasswordWithNeupId.
 * Used when neupId is passed directly (e.g. via URL param).
 * Resolves the account internally and always returns the same error to prevent account enumeration.
 */
export async function submitPasswordWithNeupId(data: {
  neupId: string;
  password: string;
  authRequestId: string;
  deferCompletion?: boolean;
}): Promise<{
  success: boolean;
  mfaRequired: boolean;
  error?: string;
  isPendingDeletion?: boolean;
  mustChangePassword?: boolean;
}> {
  const neupId = data.neupId?.trim().toLowerCase();
  const { password, authRequestId } = data;

  if (!neupId || !password || !authRequestId) {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  const request = await getAuthRequest(authRequestId, {
    expectedType: "signin",
  });
  if (!request) {
    return {
      success: false,
      mfaRequired: false,
      error: getAuthTimeoutError("signin"),
    };
  }

  const neupIdRecord = await prisma.neupId.findUnique({
    where: { id: neupId },
  });
  const accountId = neupIdRecord?.accountId;

  if (!accountId) {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { status: true, accountType: true, details: true },
  });
  if (account?.accountType === "guest") {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }
  const isPendingDeletion = account?.status === "pending_deletion";

  const passwordRecord = await prisma.authnMethod.findFirst({
    where: { accountId, type: "password", order: "primary", status: "active" },
    select: { value: true },
  });

  if (!passwordRecord) {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  const passwordCheck = await verifyPassword({
    password,
    storedHash: passwordRecord.value,
  });
  if (passwordCheck.status !== "valid") {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  if (!isPendingDeletion && accountRequiresPasswordChange(account?.details)) {
    await prisma.authnRequest.update({
      where: { id: request.id },
      data: {
        data: { neupId, isPendingDeletion: false, mustChangePassword: true },
        accountId,
        status: "pending_password_change",
      },
    });
    return { success: true, mfaRequired: false, mustChangePassword: true };
  }

  await prisma.authnRequest.update({
    where: { id: request.id },
    data: {
      data: { neupId, isPendingDeletion },
      accountId,
      status: isPendingDeletion
        ? "pending_deletion_confirmation"
        : data.deferCompletion
          ? "pending_terms"
          : "pending_completion",
    },
  });

  if (isPendingDeletion) {
    return { success: true, mfaRequired: false, isPendingDeletion: true };
  }

  if (data.deferCompletion) {
    await extendAuthRequest(request.id);
    return { success: true, mfaRequired: false };
  }

  const mfaEnabled = false;
  if (mfaEnabled) {
    await prisma.authnRequest.update({
      where: { id: request.id },
      data: { status: "pending_mfa" },
    });
    await extendAuthRequest(request.id);
    return { success: true, mfaRequired: true };
  }

  const sessionResult = await makeSessionFromRequest({
    accountId,
    loginType: "Password",
  });
  if (!sessionResult.success) {
    return {
      success: false,
      mfaRequired: false,
      error: sessionResult.error || "Failed to create session.",
    };
  }

  await prisma.authnRequest.update({
    where: { id: request.id },
    data: { status: "completed" },
  });
  return { success: true, mfaRequired: false };
}

/** Cancel a pending deletion only from its verified sign-in challenge. */
export async function cancelDeletionDuringSignin(input: {
  authRequestId: string;
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  const authRequestId = input.authRequestId?.trim();
  const password = input.password ?? "";
  if (!authRequestId || !password)
    return { success: false, error: "Invalid authentication request." };

  const request = await getAuthRequest(authRequestId, {
    expectedType: "signin",
    expectedStatuses: ["pending_deletion_confirmation"],
  });
  if (!request?.data.accountId)
    return { success: false, error: getAuthTimeoutError("signin") };

  try {
    const [account, passwordRecord] = await Promise.all([
      prisma.account.findUnique({
        where: { id: request.data.accountId },
        select: { status: true },
      }),
      prisma.authnMethod.findFirst({
        where: {
          accountId: request.data.accountId,
          type: "password",
          order: "primary",
          status: "active",
        },
        select: { value: true },
      }),
    ]);
    if (
      !account ||
      !["pending_deletion", "deletion_requested"].includes(account.status ?? "")
    ) {
      return {
        success: false,
        error: "No pending deletion request was found.",
      };
    }
    if (
      !passwordRecord?.value ||
      (await verifyPassword({ password, storedHash: passwordRecord.value }))
        .status !== "valid"
    ) {
      return { success: false, error: "Invalid credentials." };
    }

    const cancelled = await prisma.account.updateMany({
      where: { id: request.data.accountId, status: account.status },
      data: { status: "active" },
    });
    if (cancelled.count !== 1)
      return {
        success: false,
        error: "No pending deletion request was found.",
      };
    return { success: true };
  } catch {
    return { success: false, error: "Could not cancel the deletion request." };
  }
}

/**
 * Function submitPassword.
 */
export async function submitPassword(
  data: z.infer<typeof passwordSchema>,
): Promise<{
  success: boolean;
  mfaRequired: boolean;
  error?: string;
  isPendingDeletion?: boolean;
  mustChangePassword?: boolean;
}> {
  const validation = passwordSchema.safeParse(data);
  if (!validation.success) {
    return { success: false, mfaRequired: false, error: "Invalid input." };
  }

  const { password, authRequestId } = validation.data;

  const request = await getAuthRequest(authRequestId, {
    expectedType: "signin",
  });
  if (!request || !request.data.accountId) {
    return {
      success: false,
      mfaRequired: false,
      error: getAuthTimeoutError("signin"),
    };
  }

  const accountId = request.data.accountId;
  const requestData = (request.data.data as SigninRequestData) || {};
  const isPendingDeletion = requestData.isPendingDeletion;

  const passwordRecord = await prisma.authnMethod.findFirst({
    where: {
      accountId,
      type: "password",
      order: "primary",
      status: "active",
    },
    select: { value: true },
  });
  if (!passwordRecord) {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  const passwordCheck = await verifyPassword({
    password,
    storedHash: passwordRecord.value,
  });

  if (passwordCheck.status !== "valid") {
    return {
      success: false,
      mfaRequired: false,
      error: "Invalid credentials.",
    };
  }

  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { details: true },
  });
  if (!isPendingDeletion && accountRequiresPasswordChange(account?.details)) {
    await prisma.authnRequest.update({
      where: { id: request.id },
      data: {
        data: { ...requestData, mustChangePassword: true },
        status: "pending_password_change",
      },
    });
    return { success: true, mfaRequired: false, mustChangePassword: true };
  }

  if (isPendingDeletion) {
    return { success: true, mfaRequired: false, isPendingDeletion: true };
  }

  const mfaEnabled = false;
  if (mfaEnabled) {
    await prisma.authnRequest.update({
      where: { id: request.id },
      data: { status: "pending_mfa" },
    });
    await extendAuthRequest(request.id);
    return { success: true, mfaRequired: true };
  } else {
    const sessionResult = await makeSessionFromRequest({
      accountId,
      loginType: "Password",
    });

    if (!sessionResult.success) {
      return {
        success: false,
        mfaRequired: false,
        error: sessionResult.error || "Failed to create session.",
      };
    }

    await prisma.authnRequest.update({
      where: { id: request.id },
      data: { status: "completed" },
    });

    return { success: true, mfaRequired: false };
  }
}

// Replace a verified sign-in password before issuing a session when an administrator required a change.
export async function completeRequiredPasswordChange(input: {
  authRequestId: string;
  currentPassword: string;
  newPassword: string;
}) {
  const validation = z
    .object({
      authRequestId: z.string().min(1),
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8, "Password must be at least 8 characters."),
    })
    .safeParse(input);
  if (!validation.success) {
    return {
      success: false as const,
      error: validation.error.issues[0]?.message ?? "Invalid input.",
    };
  }

  const request = await getAuthRequest(validation.data.authRequestId, {
    expectedType: "signin",
  });
  if (
    !request ||
    request.data.status !== "pending_password_change" ||
    !request.data.accountId
  ) {
    return { success: false as const, error: getAuthTimeoutError("signin") };
  }

  const accountId = request.data.accountId;
  const [account, passwordRecord] = await Promise.all([
    prisma.account.findUnique({
      where: { id: accountId },
      select: { details: true },
    }),
    prisma.authnMethod.findFirst({
      where: {
        accountId,
        type: "password",
        order: "primary",
        status: "active",
      },
      select: { id: true, value: true },
    }),
  ]);
  if (!account || !passwordRecord?.value)
    return {
      success: false as const,
      error: "Could not verify the current password.",
    };
  const currentPasswordCheck = await verifyPassword({
    password: validation.data.currentPassword,
    storedHash: passwordRecord.value,
  });
  if (currentPasswordCheck.status !== "valid") {
    return { success: false as const, error: "Current password is incorrect." };
  }
  if (!accountRequiresPasswordChange(account.details)) {
    return {
      success: false as const,
      error: "A password change is no longer required.",
    };
  }

  const hashedPassword = await bcrypt.hash(validation.data.newPassword, 10);
  const details =
    account.details &&
    typeof account.details === "object" &&
    !Array.isArray(account.details)
      ? (account.details as Record<string, unknown>)
      : {};
  const security =
    details.security &&
    typeof details.security === "object" &&
    !Array.isArray(details.security)
      ? (details.security as Record<string, unknown>)
      : {};

  await prisma.$transaction([
    prisma.authnMethod.update({
      where: { id: passwordRecord.id },
      data: { value: hashedPassword, status: "active" },
    }),
    prisma.account.update({
      where: { id: accountId },
      data: {
        details: {
          ...details,
          security: { ...security, requirePasswordChangeAtNextSignIn: false },
        },
      },
    }),
    prisma.authnRequest.update({
      where: { id: request.id },
      data: { status: "pending_password" },
    }),
  ]);

  return { success: true as const };
}
