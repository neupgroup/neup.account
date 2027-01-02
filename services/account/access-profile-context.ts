"use server";

import {
  getActiveSession,
  getPersonalAccountId,
} from "@/services/account/verify";
import prisma from "@neup/core/database/prisma";
import {
  getAccountPermission,
  getGrantedAccountPermission,
} from "@/services/user";
import { hasAnyPermission } from "@/inapp/permissions/profile-permissions";
import {
  getCanonicalPermissionAudience,
  resolveNeupAccountPermissionCandidates,
  stripPermissionAudience,
} from "@/inapp/permissions/permission-catalog";

/**
 * ::neup.documentation::access-profile-context
 * ::title Access Profile Context
 *
 * Resolves the signed-in, working, and selected profiles used by access-management pages.
 *
 * ::public
 *
 * Access pages use `signedInProfile` to identify the logged-in account, `workingProfile` to identify the account being used as the actor, and `selectedProfile` to identify the account whose access data is being viewed.
 *
 * ::public end
 *
 * ::private
 *
 * The resolver prevents chained delegation by requiring a delegated working profile to be the same as the selected profile. Viewing another selected profile is allowed only when the signed-in profile has direct root-style permission or delegated managed permission for that selected profile.
 *
 * ::private end
 *
 * ::end
 */

export type AccessProfileContext = {
  signedInProfile: string;
  workingProfile: string;
  selectedProfile: string;
  permissions: string[];
  isSelf: boolean;
  isWorkingAsSignedIn: boolean;
  accessMode: "self" | "managed" | "root";
};

type ResolveAccessProfileContextInput = {
  selectedProfile?: string | null;
  workingProfile?: string | null;
  requiredPermissions?: readonly string[];
  allowManagedAccountGrant?: boolean;
  allowTeamManagementRole?: boolean;
  allowAssistantTeamRole?: boolean;
};

function normalizeProfileId(profileId?: string | null): string | null {
  const normalized = profileId?.trim();
  return normalized ? normalized : null;
}

/** Checks for a live direct account-management grant from the signed-in profile. */
async function hasActiveAccountManagementGrant(
  signedInProfile: string,
  targetProfile: string,
): Promise<boolean> {
  if (signedInProfile === targetProfile) return true;

  const grant = await prisma.accessAccount.findFirst({
    where: {
      memberAccountId: signedInProfile,
      assetAccountId: targetProfile,
    },
    select: { id: true },
  });

  return Boolean(grant);
}

/** Checks owner, manager, and guardian membership on the selected account's group. */
async function hasActiveTeamManagementRole(
  signedInProfile: string,
  targetProfile: string,
  allowAssistant = false,
): Promise<boolean> {
  const [groupMemberships, assets] = await Promise.all([
    prisma.member.findMany({
      where: { accountId: targetProfile },
      select: { parentAccountId: true },
    }),
    prisma.asset.findMany({
      where: { childAccountId: targetProfile, status: "active" },
      select: { parentAccountId: true },
    }),
  ]);
  const parentAccountIds = Array.from(
    new Set([
      targetProfile,
      ...groupMemberships.map((membership) => membership.parentAccountId),
      ...assets.map((asset) => asset.parentAccountId),
    ]),
  );
  const membership = await prisma.member.findFirst({
    where: {
      parentAccountId: { in: parentAccountIds },
      accountId: signedInProfile,
      status: "active",
      role: {
        in: allowAssistant
          ? ["manager", "owner", "guardian", "assistant"]
          : ["manager", "owner", "guardian"],
      },
    },
    select: { id: true },
  });
  return Boolean(membership);
}

/** Resolves a requested working profile after the caller has authenticated its owner. */
async function resolveWorkingProfileForSignedInAccount(
  signedInProfile: string,
  explicitWorkingProfile?: string | null,
  allowAssistantTeamRole = false,
): Promise<string | null> {
  const requestedWorkingProfile = normalizeProfileId(explicitWorkingProfile);
  const workingProfile = requestedWorkingProfile ?? signedInProfile;
  const [hasGrant, hasTeamManagementRole] = await Promise.all([
    hasActiveAccountManagementGrant(signedInProfile, workingProfile),
    hasActiveTeamManagementRole(
      signedInProfile,
      workingProfile,
      allowAssistantTeamRole,
    ),
  ]);
  return hasGrant || hasTeamManagementRole ? workingProfile : null;
}

function hasAnyRootPermission(
  grantedPermissions: string[],
  requiredPermissions: readonly string[],
): boolean {
  if (!requiredPermissions.length) return true;

  const granted = new Set(grantedPermissions);
  return requiredPermissions.some((requiredPermission) => {
    const permissionBase = getCanonicalPermissionAudience(requiredPermission)
      ? stripPermissionAudience(requiredPermission)
      : requiredPermission;

    return resolveNeupAccountPermissionCandidates(permissionBase, "root").some(
      (candidate) => granted.has(candidate),
    );
  });
}

export async function getSignedInProfile(): Promise<string | null> {
  return getPersonalAccountId();
}

export async function getWorkingProfile(
  explicitWorkingProfile?: string | null,
  signedInProfile?: string | null,
): Promise<string | null> {
  // Resolve the signed-in account from a session validated against the database.
  const authenticatedSession = await getActiveSession();
  if (!authenticatedSession) return null;

  const signedIn = signedInProfile ?? authenticatedSession.accountId;
  if (signedIn !== authenticatedSession.accountId) return null;
  return resolveWorkingProfileForSignedInAccount(
    signedIn,
    explicitWorkingProfile,
  );
}

export async function resolveAccessProfileContext(
  input: ResolveAccessProfileContextInput = {},
): Promise<AccessProfileContext | null> {
  const requiredPermissions = input.requiredPermissions ?? [];
  const signedInProfile = await getSignedInProfile();
  if (!signedInProfile) return null;

  const workingProfile = await resolveWorkingProfileForSignedInAccount(
    signedInProfile,
    input.workingProfile,
    input.allowAssistantTeamRole,
  );
  if (!workingProfile) return null;

  const selectedProfile =
    normalizeProfileId(input.selectedProfile) ?? workingProfile;

  if (
    workingProfile !== signedInProfile &&
    workingProfile !== selectedProfile
  ) {
    return null;
  }

  if (selectedProfile === signedInProfile && requiredPermissions.length === 0) {
    return {
      signedInProfile,
      workingProfile,
      selectedProfile,
      permissions: [],
      isSelf: true,
      isWorkingAsSignedIn: workingProfile === signedInProfile,
      accessMode: "self",
    };
  }

  const signedInPermissions = await getAccountPermission(signedInProfile);

  if (selectedProfile === signedInProfile) {
    if (!hasAnyPermission(signedInPermissions, requiredPermissions))
      return null;

    return {
      signedInProfile,
      workingProfile,
      selectedProfile,
      permissions: signedInPermissions,
      isSelf: true,
      isWorkingAsSignedIn: workingProfile === signedInProfile,
      accessMode: "self",
    };
  }

  const managedPermissions = await getGrantedAccountPermission(
    signedInProfile,
    selectedProfile,
  );
  const hasManagedAccess =
    requiredPermissions.length > 0 &&
    hasAnyPermission(managedPermissions, requiredPermissions);
  const hasRootAccess =
    requiredPermissions.length > 0 &&
    hasAnyRootPermission(signedInPermissions, requiredPermissions);
  const hasManagedAccountGrant = input.allowManagedAccountGrant
    ? await hasActiveAccountManagementGrant(signedInProfile, selectedProfile)
    : false;
  const hasTeamManagementRole = input.allowTeamManagementRole
    ? await hasActiveTeamManagementRole(
        signedInProfile,
        selectedProfile,
        input.allowAssistantTeamRole,
      )
    : false;

  if (
    !hasManagedAccess &&
    !hasRootAccess &&
    !hasManagedAccountGrant &&
    !hasTeamManagementRole
  ) {
    return null;
  }

  return {
    signedInProfile,
    workingProfile,
    selectedProfile,
    permissions: hasManagedAccess ? managedPermissions : signedInPermissions,
    isSelf: false,
    isWorkingAsSignedIn: workingProfile === signedInProfile,
    accessMode:
      hasManagedAccess || hasManagedAccountGrant || hasTeamManagementRole
        ? "managed"
        : "root",
  };
}
