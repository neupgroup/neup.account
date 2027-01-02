'use client';

import { useEffect, useState, useTransition } from 'react';
import { Copy, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '@neup/core/hooks/useToast';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { generateManagedPasswordResetLink, getManagedPasswordResetRequestStatus } from '@/services/manage/security/managed-account';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@neup/components/ui/dialog';

type RequestStatus = NonNullable<Awaited<ReturnType<typeof getManagedPasswordResetRequestStatus>>>;

type ResetLinkManagerProps = {
  accountId: string;
  groupPosition?: 'standalone' | 'first' | 'middle' | 'last';
};

// Format activity timestamps as a concise relative age.
function getRelativeAge(timestamp: string) {
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000));
  if (elapsedMinutes < 1) return 'just now';
  if (elapsedMinutes < 60) return `${elapsedMinutes} minute${elapsedMinutes === 1 ? '' : 's'} ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  return `${elapsedHours} hour${elapsedHours === 1 ? '' : 's'} ago`;
}

// Format the cooldown remaining before another link can be generated.
function getRetryDelay(timestamp: string) {
  const remainingMinutes = Math.max(1, Math.ceil((new Date(timestamp).getTime() - Date.now()) / 60_000));
  if (remainingMinutes < 60) return `${remainingMinutes} minute${remainingMinutes === 1 ? '' : 's'}`;
  const hours = Math.floor(remainingMinutes / 60);
  const minutes = remainingMinutes % 60;
  return minutes ? `${hours} hour${hours === 1 ? '' : 's'} ${minutes} minute${minutes === 1 ? '' : 's'}` : `${hours} hour${hours === 1 ? '' : 's'}`;
}

// Let an authorized administrator generate and copy a one-time reset link.
export function ResetLinkManager({ accountId, groupPosition }: ResetLinkManagerProps) {
  const [resetUrl, setResetUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [requestStatus, setRequestStatus] = useState<RequestStatus | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const refreshRequestStatus = async () => {
    const status = await getManagedPasswordResetRequestStatus(accountId);
    setRequestStatus(status);
  };

  useEffect(() => {
    void refreshRequestStatus();
    const statusRefreshInterval = window.setInterval(() => {
      void refreshRequestStatus();
    }, 60_000);
    return () => window.clearInterval(statusRefreshInterval);
  }, [accountId]);

  const handleGenerate = () => {
    startTransition(async () => {
      const result = await generateManagedPasswordResetLink(accountId);
      if (!result.success) {
        await refreshRequestStatus();
        if (result.errorCode === 'rate_limited') return;
        toast({ variant: 'destructive', title: 'Could not generate link', description: result.error });
        return;
      }
      const resetLink = new URL('/account/auth/reset/password', process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_URL || window.location.origin);
      resetLink.searchParams.set('token', result.token);
      setResetUrl(resetLink.toString());
      setExpiresAt(new Date(result.expiresAt).toLocaleString());
      await refreshRequestStatus();
      toast({ title: 'Reset link generated', description: 'The link expires in 30 minutes.' });
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(resetUrl);
      toast({ title: 'Copied', description: 'Password reset link copied to clipboard.' });
    } catch {
      toast({ variant: 'destructive', title: 'Copy failed', description: 'Select and copy the link manually.' });
    }
  };

  return (
    <>
      <CardGroup>
        <CardGroupItem
          iconKey="verification"
          title="Generate password reset link"
          description="Create a secure, single-use password reset link for this account."
          onClick={() => setIsDialogOpen(true)}
          className="cursor-pointer"
          groupPosition={groupPosition}
        />
      </CardGroup>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate password reset link</DialogTitle>
            <DialogDescription>Create a single-use link that expires after 30 minutes. Share it with the account owner through a trusted channel.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            {requestStatus?.lastRequestedAt && (
              <p className="text-sm text-muted-foreground">Reset requested {getRelativeAge(requestStatus.lastRequestedAt)}.</p>
            )}
            {requestStatus && (
              <p className="text-sm text-muted-foreground">
                {requestStatus.requestsLastHour} {requestStatus.requestsLastHour === 1 ? 'request' : 'requests'} made this hour.{' '}
                {requestStatus.requestsLastDay} {requestStatus.requestsLastDay === 1 ? 'request' : 'requests'} made in the last 24 hours.
              </p>
            )}
            {!requestStatus?.canRequest && requestStatus?.retryAt && (
              <div className="rounded-md bg-muted p-3 text-sm" role="status">
                <p className="font-medium">A password reset was requested recently. Please try again later.</p>
                <p className="mt-1 text-muted-foreground">
                  Try again in {getRetryDelay(requestStatus.retryAt)}.
                  {requestStatus.lastRequestedAt && ` The latest link request was ${getRelativeAge(requestStatus.lastRequestedAt)}.`}
                </p>
              </div>
            )}
            <Button type="solid" variant="primary" htmlType="button" onClick={handleGenerate} disabled={isPending || !requestStatus?.canRequest} preIcon={isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : resetUrl ? <RefreshCw className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}>
              {resetUrl ? 'Generate new link' : 'Generate reset link'}
            </Button>
            {resetUrl && (
              <div className="grid gap-2">
                <div className="flex gap-2">
                  <Input readOnly value={resetUrl} aria-label="Password reset link" />
                  <Button type="outlined" variant="secondary" htmlType="button" onClick={handleCopy} aria-label="Copy reset link" preIcon={<Copy className="h-4 w-4" />} />
                </div>
                <p className="text-xs text-muted-foreground">Expires {expiresAt}. Generating another link invalidates this one.</p>
              </div>
            )}
            {requestStatus?.recentRequests.length ? (
              <div className="grid gap-2">
                <h3 className="text-sm font-medium">Recent requests</h3>
                <CardGroup>
                  {requestStatus.recentRequests.map((request) => (
                    <CardGroupItem
                      key={request.id}
                      iconKey="history"
                      title={`Reset link requested ${getRelativeAge(request.timestamp)}`}
                      description={`Request status: ${request.status.toLowerCase()}.`}
                    />
                  ))}
                </CardGroup>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
