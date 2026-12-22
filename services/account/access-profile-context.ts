'use server';

import { getUrlParam } from '@neup/core/helpers/link/url';
import { getActiveSession, getPersonalAccountId } from '@/services/account/verify';
import prisma from '@neup/core/database/prisma';
import {
  getAccountPermission,
  getGrantedAccountPermission,
} from '@/services/user';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import {
  getCanonicalPermissionAudience,
  resolveNeupAccountPermissionCandidates,
  stripPermissionAudience,
} from '@/inapp/permissions/permission-catalog';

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
  accessMode: 'self' | 'managed' | 'root';
};

type ResolveAccessProfileContextInput = {
  selectedProfile?: string | null;
  workingProfile?: string | null;
  requiredPermissions?: readonly string[];
  allowManagedAccountGrant?: boolean;
};

function normalizeProfileId(profileId?: string | null): string | null {
  const normalized = profileId?.trim();
  return normalized ? normalized : null;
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

    return resolveNeupAccountPermissionCandidates(permissionBase, 'root')
      .some((candidate) => granted.has(candidate));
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

  const requestedWorkingProfile = normalizeProfileId(
    await getUrlParam('workingProfile', explicitWorkingProfile),
  );
  const workingProfile = requestedWorkingProfile ?? signedIn;
  if (workingProfile === signedIn) return workingProfile;

  const activeGrant = await prisma.access.findFirst({
    where: {
      memberAccountId: signedIn,
      parentAccountId: workingProfile,
      status: 'active',
      OR: [{ isTemporary: null }, { isTemporary: { gt: new Date() } }],
      role: { appId: 'neup.account' },
    },
    select: { id: true },
  });

  return activeGrant ? workingProfile : null;
}

export async function resolveAccessProfileContext(
  input: ResolveAccessProfileContextInput = {},
): Promise<AccessProfileContext | null> {
  const requiredPermissions = input.requiredPermissions ?? [];
  const signedInProfile = await getSignedInProfile();
  if (!signedInProfile) return null;

  const workingProfile = await getWorkingProfile(input.workingProfile, signedInProfile);
  if (!workingProfile) return null;

  const selectedProfile =
    normalizeProfileId(await getUrlParam('selectedProfile', input.selectedProfile)) ??
    workingProfile;

  if (workingProfile !== signedInProfile && workingProfile !== selectedProfile) {
    return null;
  }

  const signedInPermissions = await getAccountPermission(signedInProfile);

  if (selectedProfile === signedInProfile) {
    if (!hasAnyPermission(signedInPermissions, requiredPermissions)) return null;

    return {
      signedInProfile,
      workingProfile,
      selectedProfile,
      permissions: signedInPermissions,
      isSelf: true,
      isWorkingAsSignedIn: workingProfile === signedInProfile,
      accessMode: 'self',
    };
  }

  const managedPermissions = await getGrantedAccountPermission(signedInProfile, selectedProfile);
  const hasManagedAccess = requiredPermissions.length > 0 && hasAnyPermission(managedPermissions, requiredPermissions);
  const hasRootAccess = requiredPermissions.length > 0 && hasAnyRootPermission(signedInPermissions, requiredPermissions);
  const hasManagedAccountGrant = input.allowManagedAccountGrant
    ? Boolean(await prisma.access.findFirst({
        where: {
          memberAccountId: signedInProfile,
          parentAccountId: selectedProfile,
          status: 'active',
          OR: [{ isTemporary: null }, { isTemporary: { gt: new Date() } }],
          role: { appId: 'neup.account' },
        },
        select: { id: true },
      }))
    : false;

  if (!hasManagedAccess && !hasRootAccess && !hasManagedAccountGrant) {
    return null;
  }

  return {
    signedInProfile,
    workingProfile,
    selectedProfile,
    permissions: hasManagedAccess ? managedPermissions : signedInPermissions,
    isSelf: false,
    isWorkingAsSignedIn: workingProfile === signedInProfile,
    accessMode: hasManagedAccess || hasManagedAccountGrant ? 'managed' : 'root',
  };
}
