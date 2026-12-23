'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent } from '@neup/components/ui/card';
import { SearchResultCards } from '@/components/search/search-result-cards';
import type { SearchResult } from '@/services/search';

// Reveal staggered card placeholders before filling them with the fetched results.
export function SearchResultsFill({ results, workingProfile }: { results: SearchResult[]; workingProfile?: string }) {
  const [visibleCount, setVisibleCount] = useState(0);
  const [showEmptyState, setShowEmptyState] = useState(false);

  useEffect(() => {
    setVisibleCount(0);
    setShowEmptyState(false);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      if (results.length === 0) {
        setShowEmptyState(true);
      } else {
        setVisibleCount(1);
      }
    }, reducedMotion ? 120 : 780);
    return () => window.clearTimeout(timer);
  }, [results.length]);

  useEffect(() => {
    if (visibleCount === 0 || visibleCount >= results.length) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => setVisibleCount((currentCount) => currentCount + 1),
      reducedMotion ? 40 : 110,
    );
    return () => window.clearTimeout(timer);
  }, [results.length, visibleCount]);

  if (results.length === 0 && showEmptyState) {
    return (
      <div className="search-result-card-enter">
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <p>No results found for your query.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const placeholderCount = results.length === 0
    ? 1
    : Math.min(results.length - visibleCount, 5);

  return (
    <SearchResultCards
      results={results.slice(0, visibleCount)}
      placeholderCount={placeholderCount}
      workingProfile={workingProfile}
    />
  );
}
