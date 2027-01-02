"use server";

import prisma from "@neup/core/database/prisma";
import { logError } from "@/services/error-logger";
import { getActiveAccountId } from "@/services/account/verify";
import { getCurrentAccountPermission } from "@/services/user";
import { hasAnyPermission } from "@/inapp/permissions/profile-permissions";
import { compileActivityAction } from "@/services/activity/format";
import { canCurrentAccountViewApplicationLogs } from "@/services/applications/manage";
import { getAccountSelectorContext } from "@/services/account/accountSelector";

const PAGE_SIZE = 10;

export type ActivityLog = {
  id: string;
  user: string;
  neupId: string;
  actionText: string;
  actionDetails?: string[];
  actionRender?: {
    kind: "profile_display_image_changed";
    oldImageUrl: string;
    newImageUrl: string;
  };
  status: string;
  timestamp: string;
};

type GetActivitiesParams = {
  startAfter?: string;
  forCurrentUser?: boolean;
  targetId?: string;
  workingProfile?: string;
};

type GetActivitiesResponse = {
  logs: ActivityLog[];
  hasNextPage: boolean;
};

/** Remove wrapping quotes from legacy action values. */
function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  return trimmed;
}

/** Build the privileged profile image rendering details from an activity record. */
function getProfileImageActionRender(
  action: string,
  details?: unknown,
): ActivityLog["actionRender"] | null {
  if (action === "profile.displayImage.update" && Array.isArray(details)) {
    const imageDetails = details.find(
      (entry) => Boolean(entry) && typeof entry === "object",
    ) as { from?: unknown; to?: unknown } | undefined;
    if (
      typeof imageDetails?.from === "string" &&
      typeof imageDetails.to === "string"
    ) {
      return {
        kind: "profile_display_image_changed",
        oldImageUrl: imageDetails.from,
        newImageUrl: imageDetails.to,
      };
    }
  }

  const match = action.match(
    /^profile\.displayImage\.changedFrom\((.+)\)\.changedTo\((.+)\)$/,
  );
  if (!match) return null;
  return {
    kind: "profile_display_image_changed",
    oldImageUrl: unquote(match[1]),
    newImageUrl: unquote(match[2]),
  };
}

/** Fetch an authorized page of activity for the signed-in account or an application. */
export async function getActivities({
  startAfter,
  forCurrentUser = false,
  targetId,
  workingProfile,
}: GetActivitiesParams): Promise<GetActivitiesResponse> {
  const accountId = await getActiveAccountId(workingProfile);
  if (!accountId) return { logs: [], hasNextPage: false };

  const normalizedTargetId = targetId?.trim();
  if (normalizedTargetId) {
    if (!(await canCurrentAccountViewApplicationLogs(normalizedTargetId))) {
      return { logs: [], hasNextPage: false };
    }
  } else {
    const { isSelf } = await getAccountSelectorContext(accountId);
    const permissions = isSelf
      ? []
      : await getCurrentAccountPermission(accountId);
    if (
      !isSelf &&
      !hasAnyPermission(permissions, [
        "neup_account.security.recent_activities.view",
      ])
    ) {
      return { logs: [], hasNextPage: false };
    }
  }

  try {
    const isRootUser = hasAnyPermission(
      await getCurrentAccountPermission(accountId),
      ["requests.root_approval.view"],
    );
    const where = normalizedTargetId
      ? { targetAccountId: normalizedTargetId }
      : forCurrentUser
        ? { actorAccountId: accountId }
        : { targetAccountId: accountId };
    const pageDocs = await prisma.activity.findMany({
      where,
      ...(startAfter?.trim()
        ? { cursor: { id: startAfter.trim() }, skip: 1 }
        : {}),
      orderBy: { timestamp: "desc" },
      take: PAGE_SIZE + 1,
    });

    const hasNextPage = pageDocs.length > PAGE_SIZE;
    if (hasNextPage) pageDocs.pop();
    if (pageDocs.length === 0) return { logs: [], hasNextPage: false };

    const actorIds = Array.from(
      new Set(pageDocs.map((entry) => entry.actorAccountId)),
    );
    const [accounts, neupIds] = await Promise.all([
      prisma.account.findMany({
        where: { id: { in: actorIds } },
        select: {
          id: true,
          displayName: true,
          individualProfile: { select: { firstName: true, lastName: true } },
          brandProfile: { select: { brandName: true } },
        },
      }),
      prisma.neupId.findMany({
        where: { accountId: { in: actorIds }, isPrimary: true },
        select: { accountId: true, id: true },
      }),
    ]);

    const accountById = new Map(accounts.map((entry) => [entry.id, entry]));
    const neupIdByAccount = new Map(
      neupIds.map((entry) => [entry.accountId, entry.id]),
    );
    const logs = pageDocs.map((entry): ActivityLog => {
      const account = accountById.get(entry.actorAccountId);
      const compiled = compileActivityAction(entry.action, entry.details);
      const user =
        account?.brandProfile?.brandName ||
        account?.displayName ||
        `${account?.individualProfile?.firstName || ""} ${account?.individualProfile?.lastName || ""}`.trim() ||
        entry.actorAccountId;

      return {
        id: entry.id,
        user,
        neupId: neupIdByAccount.get(entry.actorAccountId) || "N/A",
        actionText: compiled.title,
        ...(isRootUser ? { actionDetails: compiled.details } : {}),
        ...(isRootUser
          ? {
              actionRender:
                getProfileImageActionRender(entry.action, entry.details) ||
                undefined,
            }
          : {}),
        status: entry.status,
        timestamp: entry.timestamp.toLocaleString(),
      };
    });

    return { logs, hasNextPage };
  } catch (error) {
    await logError("database", error, "getActivities");
    return { logs: [], hasNextPage: false };
  }
}
