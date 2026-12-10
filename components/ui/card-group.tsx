'use client';

import type { CSSProperties, ElementType, ReactNode } from 'react';
import { Children, createContext, useContext } from 'react';
import {
  AtSign,
  AppWindow,
  BarChart,
  Building,
  ChevronRight,
  Contact,
  FileText,
  CreditCard,
  Gem,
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
  position: 'standalone' | 'first' | 'middle' | 'last';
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
} as const;

type CardGroupProps = {
  children: ReactNode;
  className?: string;
  outerRadius?: number;
  innerRadius?: number;
  gap?: number;
  padding?: number;
  surfaceColor?: string;
};

// Space cards apart and assign their corner geometry from their visible position.
export function CardGroup({
  children,
  className,
  outerRadius = 24,
  innerRadius = 6,
  gap = 4,
  padding = 16,
  surfaceColor = 'hsl(var(--card))',
}: CardGroupProps) {
  const items = Children.toArray(children);

  return (
    <div className={cn('grid w-full', className)} style={{ gap }}>
      {items.map((child, index) => {
        const position = items.length === 1
          ? 'standalone'
          : index === 0
            ? 'first'
            : index === items.length - 1
              ? 'last'
              : 'middle';

        return (
          <CardGroupItemStyleContext.Provider
            key={index}
            value={{ outerRadius, innerRadius, padding, surfaceColor, position }}
          >
            {child}
          </CardGroupItemStyleContext.Provider>
        );
      })}
    </div>
  );
}

type CardGroupItemProps = {
  href?: string;
  onClick?: () => void;
  external?: boolean;
  icon?: ElementType<{ className?: string }>;
  iconKey?: keyof typeof CARD_GROUP_ICONS;
  title?: string;
  description?: ReactNode;
  children?: ReactNode;
  trailing?: ReactNode;
  iconClassName?: string;
  titleClassName?: string;
  descriptionClassName?: string;
  className?: string;
  groupPosition?: CardGroupStyle['position'];
};

// Render one linked card using the group's surface, padding, and position-aware corners.
export function CardGroupItem({
  href,
  onClick,
  external = false,
  icon: Icon,
  iconKey,
  title,
  description,
  trailing,
  iconClassName,
  titleClassName,
  descriptionClassName,
  className,
  groupPosition,
  children,
}: CardGroupItemProps) {
  const groupStyle = useContext(CardGroupItemStyleContext);
  const outerRadius = groupStyle?.outerRadius ?? 24;
  const innerRadius = groupStyle?.innerRadius ?? 6;
  const position = groupPosition ?? groupStyle?.position ?? 'standalone';
  const ItemIcon = Icon ?? (iconKey ? CARD_GROUP_ICONS[iconKey] : undefined);
  const radius = getCardGroupItemRadius(position, outerRadius, innerRadius);
  const style: CSSProperties = {
    borderRadius: radius,
    padding: groupStyle?.padding ?? 16,
    '--card-group-surface': groupStyle?.surfaceColor ?? 'hsl(var(--card))',
  } as CSSProperties & { '--card-group-surface': string };

  const itemClassName = cn(
    'flex w-full items-center gap-4 border-0 bg-[var(--card-group-surface)] text-card-foreground shadow-none transition-colors',
    (href || onClick) && 'hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-muted',
    className,
  );
  const content = children ?? (
    <>
      {ItemIcon && <ItemIcon className={cn('h-5 w-5 shrink-0 text-muted-foreground', iconClassName)} />}
      <span className="min-w-0 flex-1">
        <span className={cn('block font-medium text-foreground', titleClassName)}>{title}</span>
        <span className={cn('block text-sm text-muted-foreground', descriptionClassName)}>{description}</span>
      </span>
      {trailing}
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </>
  );

  if (external && href) {
    return <a href={href} target="_blank" rel="noopener noreferrer" style={style} className={itemClassName}>{content}</a>;
  }

  if (onClick) {
    return <button type="button" onClick={onClick} style={style} className={cn(itemClassName, 'text-left')}>{content}</button>;
  }

  if (href) {
    return <FlowLink href={href} style={style} className={itemClassName}>{content}</FlowLink>;
  }

  return <div style={style} className={itemClassName}>{content}</div>;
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
function getCardGroupItemRadius(position: CardGroupStyle['position'], outer: number, inner: number) {
  if (position === 'standalone') return outer;
  if (position === 'first') return `${outer}px ${outer}px ${inner}px ${inner}px`;
  if (position === 'last') return `${inner}px ${inner}px ${outer}px ${outer}px`;
  return inner;
}
