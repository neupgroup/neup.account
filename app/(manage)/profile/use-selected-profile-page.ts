"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getSelectedProfilePageData, type SelectedProfilePageData } from '@/services/profile';
import type { UserProfile } from '@/services/user';
import { useProfileInitialData } from './profile-initial-data';

/**
 * ::neup.documentation::profile-use-selected-profile-page
 * ::title Selected Profile Page Hook
 *
 * Resolves `/profile/*?selectedProfile=[id]` client pages to the selected account.
 *
 * ::public
 *
 * Profile detail pages use this hook to render selected-profile data without switching the active session account.
 *
 * ::public end
 *
 * ::private
 *
 * The hook delegates profile lookup and authorization to `services/profile.ts`; it only maps URL query state into client rendering state.
 *
 * ::private end
 *
 * ::end
 */

type UseSelectedProfilePageInput = {
  requiredPermissions: readonly string[];
  sessionAccountId: string | null;
  personalAccountId: string | null;
  sessionPermissions: string[] | null;
  sessionProfile?: UserProfile | null;
};

export function useSelectedProfilePage({
  requiredPermissions,
  sessionAccountId,
  personalAccountId,
  sessionPermissions,
  sessionProfile,
}: UseSelectedProfilePageInput) {
  const searchParams = useSearchParams();
  const initialData = useProfileInitialData()?.selectedProfile ?? null;
  const explicitSelectedProfile = searchParams.get('selectedProfile');
  const workingProfile = searchParams.get('workingProfile');
  // On the profile page, workingProfile is the active actor context. The server has
  // already resolved that context to the account payload, so prefer that payload
  // unless an explicit selectedProfile asks to inspect a different account.
  const selectedProfile = explicitSelectedProfile || initialData?.accountId || workingProfile || null;
  const mode = searchParams.get('mode');
  const [selectedData, setSelectedData] = useState<SelectedProfilePageData | null>(initialData);
  const selectedDataRef = useRef<SelectedProfilePageData | null>(initialData);
  const selectedProfileRef = useRef(selectedProfile);
  const requestIdRef = useRef(0);

  useEffect(() => {
    selectedProfileRef.current = selectedProfile;
  }, [selectedProfile]);
  const [loadingSelectedProfile, setLoadingSelectedProfile] = useState(false);
  const [selectedProfileDenied, setSelectedProfileDenied] = useState(false);

  const profileContextQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (explicitSelectedProfile) params.set('selectedProfile', explicitSelectedProfile);
    if (mode) params.set('mode', mode);
    if (workingProfile) params.set('workingProfile', workingProfile);
    const query = params.toString();
    return query ? `?${query}` : '';
  }, [explicitSelectedProfile, mode, workingProfile]);

  const refreshSelectedProfile = useCallback(async () => {
    if (!selectedProfile) {
      setSelectedData(null);
      selectedDataRef.current = null;
      setSelectedProfileDenied(false);
      setLoadingSelectedProfile(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    const requestedProfile = selectedProfile;
    // Keep the current server rendered profile visible while refreshing after a save.
    if (selectedDataRef.current?.accountId !== selectedProfile) setLoadingSelectedProfile(true);
    const data = await getSelectedProfilePageData({
      selectedProfile,
      workingProfile,
      requiredPermissions,
    });
    if (requestId !== requestIdRef.current || selectedProfileRef.current !== requestedProfile) return;
    selectedDataRef.current = data;
    setSelectedData(data);
    setSelectedProfileDenied(!data);
    setLoadingSelectedProfile(false);
  }, [requiredPermissions, selectedProfile, workingProfile]);

  useEffect(() => {
    if (initialData && (!explicitSelectedProfile || initialData.accountId === explicitSelectedProfile)) {
      setSelectedData(initialData);
      selectedDataRef.current = initialData;
      setSelectedProfileDenied(false);
      setLoadingSelectedProfile(false);
      return;
    }
    void refreshSelectedProfile();
  }, [explicitSelectedProfile, initialData, refreshSelectedProfile, selectedProfile]);

  return {
    selectedProfile,
    selectedProfileDenied,
    loadingSelectedProfile,
    targetAccountId: selectedData?.accountId ?? sessionAccountId,
    targetPermissions: selectedData?.permissions ?? sessionPermissions,
    targetProfile: selectedData?.profile ?? sessionProfile ?? null,
    hasFullPersonalAccess: Boolean(
      personalAccountId && (selectedData?.accountId ?? sessionAccountId) === personalAccountId,
    ),
    profileContextQuery,
    profileBackHref: `/profile${profileContextQuery}`,
    refreshSelectedProfile,
  };
}
