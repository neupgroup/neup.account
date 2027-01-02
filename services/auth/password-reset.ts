"use server";

import { createHash } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "@neup/core/database/prisma";
import { makeSessionFromRequest } from "@/services/account/makeSession";
import { getPersonalAccountId } from "@/services/account/verify";
import { activityAction } from "@/services/activity/format";

const resetPasswordSchema = z.object({
  token: z.string().min(32),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

// Check whether a reset token is the latest pending request and has not expired.
export async function getPasswordResetTokenStatus(token: string) {
  if (typeof token !== "string" || token.length < 32) return "invalid" as const;

  const requests = await prisma.authnRequest.findMany({
    where: {
      type: "password_reset",
      createdAt: { gt: new Date(Date.now() - 60 * 60_000) },
    },
    orderBy: { createdAt: "desc" },
  });
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const request = requests.find(
    (candidate) =>
      (candidate.data as { tokenHash?: string } | null)?.tokenHash ===
      tokenHash,
  );
  if (!request) return "invalid" as const;
  if (request.status !== "pending" || request.expiresAt <= new Date())
    return "expired" as const;
  return "valid" as const;
}

// Validate and consume a single-use password reset request, then replace the password hash.
export async function resetPasswordWithToken(input: {
  token: string;
  password: string;
}) {
  const validation = resetPasswordSchema.safeParse(input);
  if (!validation.success) {
    return {
      success: false as const,
      error: validation.error.issues[0]?.message ?? "Invalid reset request.",
    };
  }

  const tokenHash = createHash("sha256")
    .update(validation.data.token)
    .digest("hex");
  const resettingAccountId = await getPersonalAccountId();
  const requests = await prisma.authnRequest.findMany({
    where: {
      type: "password_reset",
      createdAt: { gt: new Date(Date.now() - 60 * 60_000) },
    },
    orderBy: { createdAt: "desc" },
  });
  const request = requests.find(
    (candidate) =>
      (candidate.data as { tokenHash?: string } | null)?.tokenHash ===
      tokenHash,
  );
  if (!request || !request.accountId) {
    return {
      success: false as const,
      errorCode: "invalid" as const,
      error: "This password reset link is invalid.",
    };
  }
  const accountId = request.accountId;
  if (request.status !== "pending" || request.expiresAt <= new Date()) {
    return {
      success: false as const,
      errorCode: "expired" as const,
      error: "This password reset link has expired.",
    };
  }

  const hashedPassword = await bcrypt.hash(validation.data.password, 10);
  const result = await prisma.$transaction(async (tx) => {
    const consumed = await tx.authnRequest.updateMany({
      where: {
        id: request.id,
        type: "password_reset",
        status: "pending",
        expiresAt: { gt: new Date() },
      },
      data: { status: "used" },
    });
    if (consumed.count !== 1) return false;

    const requestData =
      request.data &&
      typeof request.data === "object" &&
      !Array.isArray(request.data)
        ? (request.data as { requestedByAccountId?: string })
        : {};
    const activityActorAccountId =
      requestData.requestedByAccountId ||
      resettingAccountId ||
      request.accountId!;

    const existingPassword = await tx.authnMethod.findFirst({
      where: {
        accountId: request.accountId!,
        type: "password",
        order: "primary",
      },
      select: { id: true },
    });
    if (existingPassword) {
      await tx.authnMethod.update({
        where: { id: existingPassword.id },
        data: { value: hashedPassword, status: "active" },
      });
    } else {
      await tx.authnMethod.create({
        data: {
          accountId: request.accountId!,
          type: "password",
          order: "primary",
          status: "active",
          value: hashedPassword,
        },
      });
    }

    await tx.authnRequest.updateMany({
      where: { accountId, type: "password_reset", status: "pending" },
      data: { status: "expired" },
    });
    await tx.authnSession.updateMany({
      where: { accountId, validTill: { gt: new Date() } },
      data: { validTill: new Date() },
    });
    const account = await tx.account.findUnique({
      where: { id: request.accountId! },
      select: { details: true },
    });
    const details =
      account?.details &&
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
    await tx.account.update({
      where: { id: request.accountId! },
      data: {
        details: {
          ...details,
          security: { ...security, requirePasswordChangeAtNextSignIn: false },
        },
      },
    });
    await tx.activity.create({
      data: {
        targetAccountId: request.accountId!,
        actorAccountId: activityActorAccountId,
        action: activityAction.passwordReset(),
        status: "Success",
        ip: "Unknown IP",
        timestamp: new Date(),
      },
    });
    return true;
  });

  if (!result) {
    return {
      success: false as const,
      errorCode: "expired" as const,
      error: "This password reset link has expired.",
    };
  }

  const session = await makeSessionFromRequest({
    accountId: request.accountId,
    loginType: "Password Reset",
  });
  return { success: true as const, signedIn: session.success };
}
