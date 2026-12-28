'use client';

import type { CSSProperties, ElementType, ReactNode, Ref } from 'react';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  AppWindow,
  BarChart,
  Bot,
  Building,
  ChevronRight,
  Contact,
  FileText,
  CreditCard,
  Gem,
  Github,
  HeartHandshake,
  History,
  PowerOff,
  Share2,
  ShieldCheck,
  Trash2,
  UserCircle,
  Wallet,
} from '@/components/icons';
import { FlowLink } from '@/components/flow-link';
import { cn } from '@neup/core/utils';

type CardGroupStyle = {
  outerRadius: number;
  innerRadius: number;
  padding: number;
  surfaceColor: string;
  gap: number;
  separationGap: number;
  expansionThreshold: number;
  transitionDuration: number;
  expandedItemId: string | null;
  setExpandedItemId: (id: string | null) => void;
  exclusiveExpansion: boolean;
  position: 'standalone' | 'first' | 'middle' | 'last';
  register: (id: string, element: HTMLDivElement | HTMLAnchorElement | HTMLButtonElement, detached: boolean) => void;
  unregister: (id: string) => void;
  getLayout: (id: string) => { position: CardGroupStyle['position']; detached: boolean; extraTopGap: number };
};

const CardGroupItemStyleContext = createContext<CardGroupStyle | null>(null);

const CARD_GROUP_ICONS = {
  display: UserCircle,
  legal: FileText,
  demographics: HeartHandshake,
  neupid: AtSign,
  contact: Contact,
  verification: ShieldCheck,
  payment: CreditCard,
  history: History,
  activity: History,
  delete: Trash2,
  deactivate: PowerOff,
  schedule: History,
  appWindow: AppWindow,
  share: Share2,
  building: Building,
  chart: BarChart,
  wallet: Wallet,
  gem: Gem,
  application: Contact,
  configuration: FileText,
  roles: ShieldCheck,
  requests: History,
  access: UserCircle,
  logs: History,
  developmentLogs: FileText,
  github: Github,
  bot: Bot,
} as const;

type CardGroupProps = {
  children: ReactNode;
  className?: string;
  outerRadius?: number;
  innerRadius?: number;
  gap?: number;
  padding?: number;
  surfaceColor?: string;
  separationGap?: number;
  expansionThreshold?: number;
  transitionDuration?: number;
  exclusiveExpansion?: boolean;
};

// Group cards by their rendered order and let expanded cards detach when their height crosses the configured threshold.
export function CardGroup({
  children,
  className,
  outerRadius = 24,
  innerRadius = 6,
  gap = 4,
  padding = 16,
  surfaceColor = 'hsl(var(--card))',
  separationGap = 12,
  expansionThreshold = 2,
  transitionDuration = 250,
  exclusiveExpansion = false,
}: CardGroupProps) {
  const [registeredItems, setRegisteredItems] = useState<Array<{ id: string; element: HTMLElement; detached: boolean }>>([]);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const register = useCallback((id: string, element: HTMLElement, detached: boolean) => {
    setRegisteredItems((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing?.element === element && existing.detached === detached) return current;
      const next = current.filter((item) => item.id !== id);
      next.push({ id, element, detached });
      next.sort((left, right) => {
        if (left.element === right.element) return 0;
        const relation = left.element.compareDocumentPosition(right.element);
        return relation & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      return next;
    });
  }, []);
  const unregister = useCallback((id: string) => {
    setRegisteredItems((current) => current.filter((item) => item.id !== id));
  }, []);
  const getLayout = useCallback((id: string): { position: CardGroupStyle['position']; detached: boolean; extraTopGap: number } => {
    const index = registeredItems.findIndex((item) => item.id === id);
    if (index < 0) return { position: 'standalone' as const, detached: false, extraTopGap: 0 };
    const item = registeredItems[index];
    if (item.detached) {
      return { position: 'standalone' as const, detached: true, extraTopGap: index > 0 ? Math.max(0, separationGap - gap) : 0 };
    }

    let groupStart = index;
    let groupEnd = index;
    while (groupStart > 0 && !registeredItems[groupStart - 1].detached) groupStart -= 1;
    while (groupEnd < registeredItems.length - 1 && !registeredItems[groupEnd + 1].detached) groupEnd += 1;
    const position = groupStart === groupEnd
      ? 'standalone'
      : index === groupStart
        ? 'first'
        : index === groupEnd
          ? 'last'
          : 'middle';
    const previousDetached = index > 0 && registeredItems[index - 1].detached;
    return { position, detached: false, extraTopGap: index > 0 && (item.detached || previousDetached) ? Math.max(0, separationGap - gap) : 0 };
  }, [gap, registeredItems, separationGap]);
  const contextValue = useMemo(() => ({
    outerRadius,
    innerRadius,
    padding,
    surfaceColor,
    gap,
    separationGap,
    expansionThreshold,
    transitionDuration,
    expandedItemId: exclusiveExpansion ? expandedItemId : null,
    setExpandedItemId,
    exclusiveExpansion,
    position: 'standalone' as const,
    register,
    unregister,
    getLayout,
  }), [expandedItemId, exclusiveExpansion, expansionThreshold, gap, getLayout, innerRadius, outerRadius, padding, register, separationGap, surfaceColor, transitionDuration, unregister]);

  return (
    <CardGroupItemStyleContext.Provider value={contextValue}>
      <div className={cn('grid w-full', className)} style={{ gap }}>
        {children}
      </div>
    </CardGroupItemStyleContext.Provider>
  );
}

export type CardGroupItemProps = {
  id?: string;
  href?: string;
  onClick?: () => void;
  external?: boolean;
  icon?: ElementType<{ className?: string }>;
  iconKey?: keyof typeof CARD_GROUP_ICONS;
  leading?: ReactNode;
  title?: string;
  description?: ReactNode;
  children?: ReactNode | ((state: { expanded: boolean; toggle: () => void }) => ReactNode);
  trailing?: ReactNode;
  iconClassName?: string;
  titleClassName?: string;
  descriptionClassName?: string;
  className?: string;
  groupPosition?: CardGroupStyle['position'];
  paddingY?: number;
  ariaLabel?: string;
};

// Render one linked card using the group's surface, padding, and position-aware corners.
export function CardGroupItem({
  id,
  href,
  onClick,
  external = false,
  icon: Icon,
  iconKey,
  leading,
  title,
  description,
  trailing,
  iconClassName,
  titleClassName,
  descriptionClassName,
  className,
  groupPosition,
  paddingY,
  ariaLabel,
  children,
}: CardGroupItemProps) {
  const groupStyle = useContext(CardGroupItemStyleContext);
  const itemId = useId();
  const itemRef = useRef<HTMLDivElement | HTMLAnchorElement | HTMLButtonElement>(null);
  const collapsedHeight = useRef<number | null>(null);
  const [detached, setDetached] = useState(false);
  const [localExpanded, setLocalExpanded] = useState(false);
  const outerRadius = groupStyle?.outerRadius ?? 24;
  const innerRadius = groupStyle?.innerRadius ?? 6;
  const layout = groupStyle?.getLayout(itemId) ?? { position: 'standalone' as const, detached: false, extraTopGap: 0 };
  const position = groupStyle ? layout.position : groupPosition ?? layout.position;
  const registerItem = groupStyle?.register;
  const unregisterItem = groupStyle?.unregister;
  const isExpanded = groupStyle?.exclusiveExpansion
    ? groupStyle.expandedItemId === itemId
    : localExpanded;
  const toggleExpanded = useCallback(() => {
    if (groupStyle?.exclusiveExpansion) {
      groupStyle.setExpandedItemId(isExpanded ? null : itemId);
    } else {
      setLocalExpanded((current) => !current);
    }
  }, [groupStyle, isExpanded, itemId]);
  const ItemIcon = Icon ?? (iconKey ? CARD_GROUP_ICONS[iconKey] : undefined);
  const radius = getCardGroupItemRadius(position, outerRadius, innerRadius);
  const expansionThreshold = groupStyle?.expansionThreshold ?? 2;
  const style: CSSProperties = {
    borderRadius: radius,
    padding: groupStyle?.padding ?? 16,
    paddingBlock: paddingY,
    marginTop: layout.extraTopGap,
    transitionDuration: `${groupStyle?.transitionDuration ?? 250}ms`,
    '--card-group-surface': groupStyle?.surfaceColor ?? 'hsl(var(--card))',
    '--card-group-transition-duration': `${groupStyle?.transitionDuration ?? 250}ms`,
  } as CSSProperties & { '--card-group-surface': string; '--card-group-transition-duration': string };

  useEffect(() => {
    const element = itemRef.current;
    if (!element || !registerItem) return;
    registerItem(itemId, element, detached);
  }, [detached, itemId, registerItem]);

  useEffect(() => {
    return () => unregisterItem?.(itemId);
  }, [itemId, unregisterItem]);

  useEffect(() => {
    const element = itemRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.contentRect.height;
      if (collapsedHeight.current === null) {
        collapsedHeight.current = height;
        return;
      }
      setDetached(height > collapsedHeight.current * expansionThreshold);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [expansionThreshold]);

  const itemClassName = cn(
    'flex w-full items-center gap-4 border-0 bg-[var(--card-group-surface)] text-card-foreground shadow-none transition-[background-color,border-radius,margin,height] ease-in-out motion-reduce:transition-none',
    (href || onClick) && 'hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-muted',
    className,
  );
  const content = typeof children === 'function'
    ? children({ expanded: isExpanded, toggle: toggleExpanded })
    : children ?? (
    <>
      {leading ?? (ItemIcon && <ItemIcon className={cn('h-5 w-5 shrink-0 text-muted-foreground', iconClassName)} />)}
      <span className="min-w-0 flex-1">
        <span className={cn('block font-medium text-foreground', titleClassName)}>{title}</span>
        <span className={cn('block text-sm text-muted-foreground', descriptionClassName)}>{description}</span>
      </span>
      {trailing}
    </>
  );
  const contentWithActionIndicator = (
    <>
      {content}
      {(href || onClick) && <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />}
    </>
  );

  if (external && href) {
    return <a id={id} ref={itemRef as Ref<HTMLAnchorElement>} href={href} target="_blank" rel="noopener noreferrer" style={style} className={itemClassName}>{contentWithActionIndicator}</a>;
  }

  if (href && onClick) {
    return <FlowLink
      id={id}
      ref={itemRef as Ref<HTMLAnchorElement>}
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick();
      }}
      aria-label={ariaLabel}
      style={style}
      className={itemClassName}
    >{contentWithActionIndicator}</FlowLink>;
  }

  if (onClick) {
    return <button id={id} ref={itemRef as Ref<HTMLButtonElement>} type="button" onClick={onClick} aria-label={ariaLabel} style={style} className={cn(itemClassName, 'text-left')}>{contentWithActionIndicator}</button>;
  }

  if (href) {
    return <FlowLink id={id} ref={itemRef as Ref<HTMLAnchorElement>} href={href} style={style} className={itemClassName}>{contentWithActionIndicator}</FlowLink>;
  }

  return <div id={id} ref={itemRef as Ref<HTMLDivElement>} style={style} className={itemClassName}>{contentWithActionIndicator}</div>;
}

// Keep the grouped-card loading state visually aligned with the finished cards.
export function CardGroupSkeleton({ count = 3, className, staggered = false, staggerDelay = 0 }: {
  count?: number;
  className?: string;
  staggered?: boolean;
  staggerDelay?: number;
}) {
  return (
    <div className={cn('grid w-full', className)} style={{ gap: 4 }} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const position = count === 1
          ? 'standalone'
          : index === 0
            ? 'first'
            : index === count - 1
              ? 'last'
              : 'middle';

        return (
          <div
            key={index}
            className={cn(
              'flex h-[72px] items-center gap-4 bg-card p-4',
              !staggered && 'animate-pulse',
              staggered && 'search-skeleton-enter',
            )}
            style={{
              borderRadius: getCardGroupItemRadius(position, 24, 6),
              animationDelay: staggered ? `${staggerDelay + index * 100}ms` : undefined,
            }}
          >
            <div className="h-5 w-5 rounded bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-muted" />
              <div className="h-3 w-2/3 rounded bg-muted" />
            </div>
            <div className="h-5 w-5 rounded bg-muted" />
          </div>
        );
      })}
    </div>
  );
}

// Render one animated placeholder inside an existing card group so it can be replaced in place.
export function CardGroupPlaceholder({ animationDelay = 0 }: { animationDelay?: number }) {
  const groupStyle = useContext(CardGroupItemStyleContext);
  const position = groupStyle?.position ?? 'standalone';
  const outerRadius = groupStyle?.outerRadius ?? 24;
  const innerRadius = groupStyle?.innerRadius ?? 6;

  return (
    <div
      aria-hidden="true"
      className="search-skeleton-enter flex h-[72px] items-center gap-4 bg-card p-4"
      style={{
        borderRadius: getCardGroupItemRadius(position, outerRadius, innerRadius),
        padding: groupStyle?.padding ?? 16,
        animationDelay: `${animationDelay}ms`,
      }}
    >
      <div className="h-5 w-5 rounded bg-muted" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-1/3 rounded bg-muted" />
        <div className="h-3 w-2/3 rounded bg-muted" />
      </div>
      <div className="h-5 w-5 rounded bg-muted" />
    </div>
  );
}

// Return the corner radius pattern specified for each card position.
export function getCardGroupItemRadius(position: CardGroupStyle['position'], outer: number, inner: number) {
  if (position === 'standalone') return outer;
  if (position === 'first') return `${outer}px ${outer}px ${inner}px ${inner}px`;
  if (position === 'last') return `${inner}px ${inner}px ${outer}px ${outer}px`;
  return inner;
}
