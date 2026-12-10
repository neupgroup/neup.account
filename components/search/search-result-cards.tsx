'use client';

import { ShieldCheck, UserCircle } from 'lucide-react';
import { Badge } from '@neup/components/ui/badge';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import type { SearchResult } from '@/services/search';

// Render search results as the same position-aware cards used on the homepage.
export function SearchResultCards({ results }: { results: SearchResult[] }) {
  return (
    <CardGroup>
      {results.map((item) => (
        <CardGroupItem
          key={item.id}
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
      ))}
    </CardGroup>
  );
}
