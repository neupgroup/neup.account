'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { redirectInApp } from '@neup/core/helpers/link/navigation';

type HomepageSearchContextValue = {
  query: string;
  setQuery: (query: string) => void;
  submit: () => void;
};

const HomepageSearchContext = createContext<HomepageSearchContextValue | null>(null);

// Keep the typed search query available and animate the homepage before opening results.
export function HomepageSearchExperience({ children, workingProfile }: { children: ReactNode; workingProfile?: string }) {
  const [query, setQuery] = useState('');
  const router = useRouter();

  function submit() {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) return;
    const params = new URLSearchParams({ q: normalizedQuery });
    if (workingProfile) params.set('workingProfile', workingProfile);
    redirectInApp(router, `/search?${params.toString()}`);
  }

  return (
    <HomepageSearchContext.Provider value={{ query, setQuery, submit }}>
      {children}
    </HomepageSearchContext.Provider>
  );
}

// Read the current query and submit action from the homepage search experience.
export function useHomepageSearch() {
  const context = useContext(HomepageSearchContext);
  if (!context) {
    throw new Error('useHomepageSearch must be used within HomepageSearchExperience.');
  }
  return context;
}
