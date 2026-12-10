'use client';

import { ShieldCheck, UserCircle } from 'lucide-react';
import { Badge } from '@neup/components/ui/badge';
import { CardGroup, CardGroupItem, CardGroupPlaceholder } from '@/components/ui/card-group';
import type { SearchResult } from '@/services/search';

// Render search results as the same position-aware cards used on the homepage.
export function SearchResultCards({ results, placeholderCount = 0 }: {
  results: SearchResult[];
  placeholderCount?: number;
}) {
  return (
    <CardGroup>
      {results.map((item) => (
        <div
          key={item.id}
          className="search-result-card-enter"
        >
          <CardGroupItem
            href={item.url}
            icon={item.type === 'permission' ? ShieldCheck : UserCircle}
            title={item.title}
            description={item.description}
            iconClassName="h-8 w-8"
            titleClassName="group-hover:underline"
            descriptionClassName="truncate"
            trailing={<Badge variant="outline">{item.type}</Badge>}
            className="group"
          />
        </div>
      ))}
      {Array.from({ length: placeholderCount }, (_, index) => (
        <CardGroupPlaceholder
          key={`search-placeholder-${results.length + index}`}
          animationDelay={index * 100}
        />
      ))}
    </CardGroup>
  );
}
