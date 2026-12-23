import { APP_BASE_PATH } from '@neup/core/appconfig';

export type WorkingProfileSummary = {
  accountId: string;
  neupIdPrimary: string | null;
  nameDisplay: string | null;
  displayImage: string | null;
  accountType: string | null;
  permissions: string[];
};

/** Loads the display summary for a delegated account through the authenticated API. */
export async function getWorkingProfileSummary(workingProfile: string): Promise<WorkingProfileSummary | null> {
  const sessionUrl = new URL(`${APP_BASE_PATH}/bridge/api.v1/auth/me`, window.location.origin);
  sessionUrl.searchParams.set('workingProfile', workingProfile);
  const response = await fetch(sessionUrl.toString(), {
    cache: 'no-store',
    credentials: 'include',
  });
  if (!response.ok) return null;

  const payload: unknown = await response.json().catch(() => null);
  if (!payload || typeof payload !== 'object' || !('profileInfo' in payload)) return null;
  const profileInfo = (payload as {
    accountId?: string;
    permissions?: string[];
    profileInfo?: { neupIdPrimary?: string; nameDisplay?: string; displayName?: string; accountPhoto?: string; accountType?: string };
  }).profileInfo;
  const sessionPayload = payload as { accountId?: string; permissions?: string[] };

  return {
    accountId: sessionPayload.accountId ?? workingProfile,
    neupIdPrimary: profileInfo?.neupIdPrimary || null,
    nameDisplay: profileInfo?.nameDisplay || profileInfo?.displayName || null,
    displayImage: profileInfo?.accountPhoto || null,
    accountType: profileInfo?.accountType || null,
    permissions: Array.isArray(sessionPayload.permissions) ? sessionPayload.permissions : [],
  };
}
