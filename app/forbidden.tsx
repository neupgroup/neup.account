import { ShieldAlert } from 'lucide-react';

import { FlowLink } from '@/components/flow-link';
import { FlowLinkButton } from '@/components/flow-link-button';

export default function Forbidden() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center p-6 text-center">
      <ShieldAlert className="h-16 w-16 text-primary" />
      <h1 className="mt-4 font-bold tracking-tight text-foreground text-2xl leading-8">
        Permission Required
      </h1>
      <p className="mt-4 text-muted-foreground text-sm leading-6">
        You do not have permission to view this page.
      </p>
      <FlowLinkButton variant="primary" type="solid" className="mt-8" href="/">
        Go back home
      </FlowLinkButton>
    </div>
  );
}
