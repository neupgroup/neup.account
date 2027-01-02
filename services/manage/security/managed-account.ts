"use server";

import { createHash, randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import prisma from "@neup/core/database/prisma";
import { checkPermissions } from "@/services/user";
import { getPersonalAccountId } from "@/services/account/verify";

const PASSWORD_RESET_EXPIRY_MINUTES = 30;
const PASSWORD_RESET_ACTIVITY = "Admin generated password reset link";
const HOURLY_REQUEST_LIMIT = 5;
const DAILY_REQUEST_LIMIT = 24;

type PasswordResetRequestStatus = {
  canRequest: boolean;
  requestsLastHour: number;
  requestsLastDay: number;
  lastRequestedAt: string | null;
  retryAt: string | null;
  recentRequests: Array<{ id: string; timestamp: string; status: string }>;
};

/** Load safe overview fields for the managed-account security page. */
export async function getManagedAccountSecurityOverview(accountId: string) {
  const [authMethods, latestActivity] = await Promise.all([
    prisma.authnMethod.findMany({
      where: { accountId, status: "active" },
      select: { type: true },
    }),
    prisma.activity.findMany({
      where: { targetAccountId: accountId },
      orderBy: { timestamp: "desc" },
      take: 5,
      select: {
        id: true,
        action: true,
        status: true,
        timestamp: true,
        ip: true,
        geolocation: true,
      },
    }),
  ]);
  return {
    hasAuthenticator: authMethods.some((method) => method.type === "totpToken"),
    latestActivity,
  };
}

// Return the number of currently valid sessions for a managed account.
export async function getManagedAccountActiveSessionCount(accountId: string) {
  if (!(await checkPermissions(["root.account.view"]))) return null;
  return prisma.authnSession.count({
    where: { accountId, validTill: { gt: new Date() } },
  });
}

// Read password reset request history from the same activity records shown in the account activity viewer.
export async function getManagedPasswordResetRequestStatus(
  accountId: string,
): Promise<PasswordResetRequestStatus | null> {
  if (!(await checkPermissions(["root.account.view"]))) return null;
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 60 * 60_000);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000);
  const requests = await prisma.activity.findMany({
    where: {
      targetAccountId: accountId,
      action: PASSWORD_RESET_ACTIVITY,
      timestamp: { gte: dayAgo },
    },
    orderBy: { timestamp: "desc" },
    select: { id: true, timestamp: true, status: true },
  });
  const hourlyRequests = requests.filter(
    (request) => request.timestamp >= hourAgo,
  );
  const limits = [
    hourlyRequests.length >= HOURLY_REQUEST_LIMIT
      ? new Date(
          hourlyRequests[hourlyRequests.length - 1].timestamp.getTime() +
            60 * 60_000,
        )
      : null,
    requests.length >= DAILY_REQUEST_LIMIT
      ? new Date(
          requests[requests.length - 1].timestamp.getTime() + 24 * 60 * 60_000,
        )
      : null,
  ].filter((date): date is Date => Boolean(date));
  const retryAt = limits.length
    ? new Date(Math.max(...limits.map((date) => date.getTime())))
    : null;

  return {
    canRequest: !retryAt,
    requestsLastHour: hourlyRequests.length,
    requestsLastDay: requests.length,
    lastRequestedAt: requests[0]?.timestamp.toISOString() ?? null,
    retryAt: retryAt?.toISOString() ?? null,
    recentRequests: requests.slice(0, 5).map((request) => ({
      id: request.id,
      timestamp: request.timestamp.toISOString(),
      status: request.status,
    })),
  };
}

// Generate a one-time password reset link for a managed account.
export async function generateManagedPasswordResetLink(accountId: string) {
  if (!(await checkPermissions(["root.account.view"]))) {
    return { success: false as const, error: "Permission denied." };
  }

  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { id: true },
  });
  if (!account) return { success: false as const, error: "Account not found." };

  const requestStatus = await getManagedPasswordResetRequestStatus(accountId);
  if (!requestStatus?.canRequest) {
    return {
      success: false as const,
      errorCode: "rate_limited" as const,
      error: "A password reset was requested recently. Please try again later.",
      retryAt: requestStatus?.retryAt ?? null,
      lastRequestedAt: requestStatus?.lastRequestedAt ?? null,
    };
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(
    Date.now() + PASSWORD_RESET_EXPIRY_MINUTES * 60_000,
  );

  const adminAccountId = await getPersonalAccountId();
  if (!adminAccountId)
    return {
      success: false as const,
      error: "Administrator account not found.",
    };

  await prisma.$transaction([
    prisma.authnRequest.updateMany({
      where: { accountId, type: "password_reset", status: "pending" },
      data: { status: "expired" },
    }),
    prisma.authnRequest.create({
      data: {
        type: "password_reset",
        status: "pending",
        accountId,
        data: { tokenHash, requestedByAccountId: adminAccountId },
        expiresAt,
      },
    }),
    prisma.activity.create({
      data: {
        targetAccountId: accountId,
        actorAccountId: adminAccountId,
        action: PASSWORD_RESET_ACTIVITY,
        status: "Success",
        ip: "Unknown IP",
        timestamp: new Date(),
      },
    }),
  ]);

  revalidatePath(`/manage/${accountId}/security`);
  return {
    success: true as const,
    token: rawToken,
    expiresAt: expiresAt.toISOString(),
  };
}

// Expire all currently valid sessions for a managed account.
export async function expireManagedAccountSessions(accountId: string) {
  if (!(await checkPermissions(["root.account.view"]))) {
    return { success: false as const, error: "Permission denied." };
  }
  const adminAccountId = await getPersonalAccountId();
  if (!adminAccountId)
    return {
      success: false as const,
      error: "Administrator account not found.",
    };

  const now = new Date();
  const result = await prisma.authnSession.updateMany({
    where: { accountId, validTill: { gt: now } },
    data: { validTill: now },
  });
  await prisma.activity.create({
    data: {
      targetAccountId: accountId,
      actorAccountId: adminAccountId,
      action: "Admin expired all authenticated sessions",
      status: "Success",
      ip: "Unknown IP",
      timestamp: now,
    },
  });
  revalidatePath(`/manage/${accountId}/security`);
  return { success: true as const, expiredCount: result.count };
}

// Require the managed account owner to replace their password at the next sign-in.
export async function requirePasswordChangeAtNextSignIn(accountId: string) {
  if (!(await checkPermissions(["root.account.view"]))) {
    return { success: false as const, error: "Permission denied." };
  }
  const adminAccountId = await getPersonalAccountId();
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { details: true },
  });
  if (!adminAccountId || !account)
    return { success: false as const, error: "Account not found." };

  const password = await prisma.authnMethod.findFirst({
    where: { accountId, type: "password", order: "primary", status: "active" },
    select: { id: true },
  });
  if (!password)
    return {
      success: false as const,
      error: "This account does not have a password to change.",
    };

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
    prisma.account.update({
      where: { id: accountId },
      data: {
        details: {
          ...details,
          security: { ...security, requirePasswordChangeAtNextSignIn: true },
        },
      },
    }),
    prisma.activity.create({
      data: {
        targetAccountId: accountId,
        actorAccountId: adminAccountId,
        action: "Password change required at next sign-in",
        status: "Success",
        ip: "Unknown IP",
        timestamp: new Date(),
      },
    }),
  ]);
  revalidatePath(`/manage/${accountId}/security`);
  return { success: true as const };
}

// Disable the authenticator configured on a managed account and record the administrator action.
export async function disableManagedAccountAuthenticator(accountId: string) {
  if (!(await checkPermissions(["root.account.view"]))) {
    return { success: false as const, error: "Permission denied." };
  }
  const adminAccountId = await getPersonalAccountId();
  if (!adminAccountId)
    return {
      success: false as const,
      error: "Administrator account not found.",
    };

  const authenticator = await prisma.authnMethod.findFirst({
    where: { accountId, type: "totpToken", status: "active" },
    select: { id: true },
  });
  if (!authenticator)
    return {
      success: false as const,
      error: "This account has no active authenticator.",
    };

  const now = new Date();
  await prisma.$transaction([
    prisma.authnMethod.deleteMany({ where: { accountId, type: "totpToken" } }),
    prisma.activity.create({
      data: {
        targetAccountId: accountId,
        actorAccountId: adminAccountId,
        action: "security.totp.disabled",
        status: "Success",
        ip: "Unknown IP",
        timestamp: now,
      },
    }),
  ]);
  revalidatePath(`/manage/${accountId}/security`);
  return { success: true as const };
}
