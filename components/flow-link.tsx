'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ComponentProps } from 'react';
import { Suspense } from 'react';
import { appendFlowParamsObject, getFlowParams } from '@/inapp/auth/callbacks';
import { appendStickyQueryParams } from '@neup/core/helpers/link/navigation';

type FlowLinkProps = ComponentProps<typeof Link>;

function FlowLinkInner({ href, ...props }: FlowLinkProps) {
  const searchParams = useSearchParams();
  const flowParams = getFlowParams(searchParams);
  const hrefString = typeof href === 'string' ? href : href.toString();
  const stickyParams = new URLSearchParams(searchParams.toString());
  if (stickyParams.get('mode') === 'root') stickyParams.delete('mode');
  const finalHref = appendStickyQueryParams(
    appendFlowParamsObject(hrefString, flowParams),
    stickyParams,
  );

  return <Link href={finalHref} {...props} />;
}

export function FlowLink({ href, ...props }: FlowLinkProps) {
  return (
    <Suspense fallback={<Link href={href} {...props} />}>
      <FlowLinkInner href={href} {...props} />
    </Suspense>
  );
}
