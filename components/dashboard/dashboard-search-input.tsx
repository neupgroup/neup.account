'use client';

import { SearchBar } from '@/components/search/search-bar';
import { useHomepageSearch } from './homepage-search-experience';

/** Submits homepage search terms to the dedicated search page. */
export function DashboardSearchInput() {
  const { query, setQuery, submit } = useHomepageSearch();

  /** Navigate to the search page after the homepage exit animation. */
  function handleSearch() {
    submit();
  }

  return (
    <SearchBar value={query} onChange={setQuery} onSubmit={handleSearch} />
  );
}
