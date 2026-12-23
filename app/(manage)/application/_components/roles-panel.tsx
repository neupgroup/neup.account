'use client';

/*
::neup.documentation::application-roles-panel
::title Application Roles Panel

Lists application roles and the webhook sync actions for authz data.

::public

The panel shows each role's `scope_for`, `scope_level`, and default-role state, and also exposes push/reset actions for webhook-based authz sync.

::public end

::end
*/

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useToast } from '@neup/core/hooks/useToast';
import { Button } from '@neup/components/ui/button';
import { Badge } from '@neup/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@neup/components/ui/dialog';
import {
  pushAuthzToWebhook,
  clearAuthzPushStatus,
  type AppRole,
} from '@/services/applications/authz-manage';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { ChevronRight, ShieldCheck } from '@/components/icons';

type Props = {
  appId: string;
  canManage: boolean;
  canResetPush: boolean;
  initialRoles: AppRole[];
  hasWebhook: boolean;
  defaultRoleId: string | null;
};

export function RolesPanel({ appId, canManage, canResetPush, initialRoles, hasWebhook, defaultRoleId }: Props) {
  const workingProfile = useSearchParams().get('workingProfile')?.trim();
  const { toast } = useToast();
  const [pushPending, setPushPending] = useState(false);
  const [clearPending, setClearPending] = useState(false);
  const [isClearConfirmationOpen, setIsClearConfirmationOpen] = useState(false);

  const handlePush = async () => {
    setPushPending(true);
    const result = await pushAuthzToWebhook(appId);
    setPushPending(false);
    if (!result.success) {
      toast({ variant: 'destructive', title: 'Push failed', description: result.error || 'Could not push data.' });
      return;
    }
    if (result.pushed === 0) {
      toast({ title: 'Nothing to push', description: 'No role-permission mappings exist yet.' });
      return;
    }
    toast({ title: 'Pushed', description: `${result.pushed} role-permission mapping${result.pushed === 1 ? '' : 's'} sent to webhook.` });
  };

  const handleClearPushStatus = async () => {
    setIsClearConfirmationOpen(false);
    setClearPending(true);
    const result = await clearAuthzPushStatus(appId);
    setClearPending(false);

    if (!result.success) {
      toast({ variant: 'destructive', title: 'Failed', description: result.error || 'Could not clear push status.' });
      return;
    }

    toast({
      title: 'Push status cleared',
      description: `Reset ${result.cleared.roles} role${result.cleared.roles === 1 ? '' : 's'} and ${result.cleared.access} access grant${result.cleared.access === 1 ? '' : 's'}.`,
    });
  };

  return (
    <div className="grid gap-6">
      <CardGroup>
        {canManage ? (
          <CardGroupItem
            href={applicationHref('/application/roles/add', appId, { mode: 'root', ...(workingProfile ? { workingProfile } : {}) })}
            iconKey="roles"
            title="Create a role"
            description="Define the role title, description, and scope policy."
          />
        ) : null}

        {initialRoles.length > 0 ? (
          initialRoles.map((role) => (
            <CardGroupItem
              key={role.id}
              href={applicationHref(`/application/roles/${role.id}`, appId, { mode: 'root', ...(workingProfile ? { workingProfile } : {}) })}
              className="items-start"
            >
              <ShieldCheck className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-base font-medium leading-6 text-foreground">{role.name}</p>
                  {role.scopeFor.map((label) => (
                    <Badge key={label} variant="outline" className="text-xs">{label}</Badge>
                  ))}
                  <Badge variant="outline" className="text-xs">{role.scopeLevel}</Badge>
                  {defaultRoleId === role.id ? (
                    <Badge className="text-xs">Default</Badge>
                  ) : null}
                </div>
                <p className="truncate text-sm text-muted-foreground">{role.description || 'No description'}</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </CardGroupItem>
          ))
        ) : (
          <CardGroupItem className="justify-center text-sm text-muted-foreground">
            No roles yet.
          </CardGroupItem>
        )}
      </CardGroup>

      {/* Push to webhook */}
      <CardGroup>
        <CardGroupItem className="items-start">
          <div className="w-full space-y-3">
            <p className="text-base font-semibold">Push to Application</p>
            <p className="text-sm text-muted-foreground">
            Send all current role-permission mappings to the registered webhook endpoint.
            {!hasWebhook && ' No webhook URL is configured — set one in the application settings first.'}
            </p>
            <p className="text-sm text-muted-foreground">
              Pushes every <code className="rounded bg-muted px-1 py-0.5 text-xs">authz_role_capability</code> record
              for this app to the webhook as individual <code className="rounded bg-muted px-1 py-0.5 text-xs">insert</code> operations.
            </p>
            {canManage ? (
              <Button variant="primary" type="solid" htmlType="button" onClick={handlePush} disabled={pushPending || !hasWebhook}>
                {pushPending ? 'Pushing...' : 'Push All to App'}
              </Button>
            ) : null}
          </div>
        </CardGroupItem>

      {canResetPush ? (
        <CardGroupItem className="items-start">
          <div className="w-full space-y-3">
            <p className="text-base font-semibold">Reset Push Status</p>
            <p className="text-sm text-muted-foreground">
              Clears the <code className="rounded bg-muted px-1 py-0.5 text-xs">pushed</code> flag on roles and access grants for this application.
            </p>
            <p className="text-sm text-muted-foreground">
              Use this if your client’s synced authz data is corrupted and you need to re-sync from scratch.
            </p>
            <Button htmlType="button" type="outlined" variant="primary" onClick={() => setIsClearConfirmationOpen(true)} disabled={clearPending}>
              {clearPending ? 'Clearing...' : 'Clear Push Status'}
            </Button>
            <Dialog open={isClearConfirmationOpen} onOpenChange={setIsClearConfirmationOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Clear push status?</DialogTitle>
                  <DialogDescription>
                    This resets the pushed status for all roles and access grants, so external apps can sync them again.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button htmlType="button" type="outlined" variant="primary" onClick={() => setIsClearConfirmationOpen(false)}>
                    Cancel
                  </Button>
                  <Button htmlType="button" type="solid" variant="danger" onClick={handleClearPushStatus} disabled={clearPending}>
                    Clear Push Status
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardGroupItem>
      ) : null}
      </CardGroup>
    </div>
  );
}
