import { APP_BASE_PATH } from '@neup/core/appconfig';

export type WorkingProfileSummary = {
  neupIdPrimary: string | null;
  nameDisplay: string | null;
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
    profileInfo?: { neupIdPrimary?: string; nameDisplay?: string };
  }).profileInfo;

  return {
    neupIdPrimary: profileInfo?.neupIdPrimary || null,
    nameDisplay: profileInfo?.nameDisplay || null,
  };
}
