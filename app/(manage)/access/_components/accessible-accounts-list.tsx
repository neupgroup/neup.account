'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { AccountListItem } from '@/components/elements/account-item';
import type { AccessibleAccount } from '@/services/manage/accounts';
import { CardGroup } from '@/components/ui/card-group';

const ACCOUNT_PAGE_SIZE = 10;

// Reveal accessible accounts in ten-item batches as the user approaches the list end.
export function AccessibleAccountsList({
  accounts,
  leadingItems = [],
  emptyItem,
}: {
  accounts: AccessibleAccount[];
  leadingItems?: ReactNode[];
  emptyItem?: ReactNode;
}) {
  const [visibleCount, setVisibleCount] = useState(ACCOUNT_PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMore = visibleCount < accounts.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((current) => Math.min(current + ACCOUNT_PAGE_SIZE, accounts.length));
        }
      },
      { rootMargin: '240px 0px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [accounts.length, hasMore]);

  return (
    <>
      <CardGroup>
        {leadingItems}
        {accounts.slice(0, visibleCount).map((account) => (
          <AccountListItem key={account.aid} account={{ ...account, nid: account.neupId }} switchAccount />
        ))}
        {accounts.length === 0 ? emptyItem : null}
      </CardGroup>
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
    </>
  );
}
