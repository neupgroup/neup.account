'use client';

import type { ComponentProps, MouseEventHandler, ReactNode } from 'react';
import { buttonVariants, type ButtonStyleProps } from '@neup/components/styles/button';
import { FlowLink } from '@/components/flow-link';

type FlowLinkButtonProps = Omit<ComponentProps<typeof FlowLink>, 'className'> & ButtonStyleProps & {
  children?: ReactNode;
  preIcon?: ReactNode;
  postIcon?: ReactNode;
  disabled?: boolean;
};

// Render a FlowLink with the shared button styles and icon slots.
export function FlowLinkButton({
  className,
  type = 'solid',
  variant = 'primary',
  size = 'default',
  alignment = 'center',
  preIcon,
  postIcon,
  disabled = false,
  onClick,
  tabIndex,
  children,
  ...linkProps
}: FlowLinkButtonProps) {
  const handleClick: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <FlowLink
      {...linkProps}
      onClick={handleClick}
      aria-disabled={disabled || linkProps['aria-disabled']}
      tabIndex={disabled ? -1 : tabIndex}
      className={buttonVariants({
        type,
        variant,
        size,
        alignment,
        className: `${className ?? ''} ${disabled ? 'pointer-events-none cursor-not-allowed opacity-50' : 'pointer-events-auto cursor-pointer'}`,
      })}
    >
      {preIcon}
      {children}
      {postIcon}
    </FlowLink>
  );
}
