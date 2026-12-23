'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import type { SelectedProfilePageData } from '@/services/profile';

export type ProfileInitialData = {
  selectedProfile: SelectedProfilePageData;
  contacts: Record<string, string>;
  neupIds: string[];
};

const ProfileInitialDataContext = createContext<ProfileInitialData | null>(null);

// Provide profile values fetched by the server to client-side profile editors on their first render.
export function ProfileInitialDataProvider({ value, children }: { value: ProfileInitialData; children: ReactNode }) {
  return <ProfileInitialDataContext.Provider value={value}>{children}</ProfileInitialDataContext.Provider>;
}

// Read the server-provided profile payload used to initialize each profile editor.
export function useProfileInitialData() {
  const value = useContext(ProfileInitialDataContext);
  const searchParams = useSearchParams();
  const expectedProfile = searchParams.get('selectedProfile') || searchParams.get('workingProfile');
  if (expectedProfile && value?.selectedProfile.accountId !== expectedProfile) return null;
  return value;
}
