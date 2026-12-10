import { FlowLink } from '@/components/flow-link';

import { AlertTriangle } from 'lucide-react';
import { FlowLinkButton } from '@/components/flow-link-button';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center p-6 text-center">
      <AlertTriangle className="h-16 w-16 text-primary" />
      <h1 className="mt-4 font-bold tracking-tight text-foreground text-2xl leading-8">
        Page Not Found
      </h1>
      <p className="mt-4 text-muted-foreground text-sm leading-6">
        Sorry, we couldn't find the page you're looking for. It might have been moved or
        deleted.
      </p>
      <FlowLinkButton variant="primary" type="solid" className="mt-8" href="/">
        Go back home
      </FlowLinkButton>
    </div>
  );
}
