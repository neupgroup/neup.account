'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { redirectInApp } from '@neup/core/helpers/link/navigation';
import { SearchBar } from './search-bar';

// Keep the search bar in sync with the query shown on the search results page.
export function SearchPageBar({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const router = useRouter();

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  function submit() {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) return;
    redirectInApp(router, `/search?q=${encodeURIComponent(normalizedQuery)}`);
  }

  return <SearchBar value={query} onChange={setQuery} onSubmit={submit} />;
}
