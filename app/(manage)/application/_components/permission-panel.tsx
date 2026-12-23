'use client';

/*
::neup.documentation::application-permission-panel
::title Application Permission Panel

Lists application permissions and provides the inline creation dialog for new permissions.

::public

This panel powers the top-level permissions page, including search and creation of permissions with `scope_for` and `scope_level`.

::public end

::end
*/

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@neup/core/hooks/useToast';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { Textarea } from '@neup/components/ui/textarea';
import { Badge } from '@neup/components/ui/badge';
import { ChevronRight, Plus, ShieldCheck } from '@/components/icons';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@neup/components/ui/dialog';
import {
  createAppPermission,
  type AppPermission,
} from '@/services/applications/authz-manage';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';
import { redirectInApp } from '@neup/core/helpers/link/navigation';
import { ScopeForSelector, ScopeLevelSelector } from './authz-scope-policy-selector';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

type Props = {
  appId: string;
  initialPermissions: AppPermission[];
  canManage: boolean;
  mode?: string;
};

type PermissionSearchFilters = {
  nameTerms: string[];
  plainTerms: string[];
  sort: 'asc' | 'desc';
};

function permissionDetailPath(permissionId: string): string {
  return `/application/permissions/${encodeURIComponent(permissionId)}`;
}

function parsePermissionSearch(input: string): PermissionSearchFilters {
  const filters: PermissionSearchFilters = {
    nameTerms: [],
    plainTerms: [],
    sort: 'asc',
  };

  const segments = input
    .split('&')
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length === 0 && input.trim()) {
    filters.plainTerms.push(input.trim().toLowerCase());
    return filters;
  }

  for (const segment of segments) {
    const separatorIndex = segment.indexOf(':');
    if (separatorIndex === -1) {
      filters.plainTerms.push(segment.toLowerCase());
      continue;
    }

    const key = segment.slice(0, separatorIndex).trim().toLowerCase();
    const rawValue = segment.slice(separatorIndex + 1).trim();
    if (!rawValue) continue;

    if (key === 'sort') {
      const normalizedSort = rawValue.toLowerCase();
      if (normalizedSort === 'asc' || normalizedSort === 'desc') {
        filters.sort = normalizedSort;
      }
      continue;
    }

    if (key === 'name') {
      filters.nameTerms.push(rawValue.toLowerCase());
      continue;
    }

    filters.plainTerms.push(segment.toLowerCase());
  }

  return filters;
}

export function PermissionPanel({
  appId,
  initialPermissions,
  canManage,
  mode,
}: Props) {
  const router = useRouter();
  const workingProfile = useSearchParams().get('workingProfile')?.trim();
  const { toast } = useToast();
  const [permissions, setPermissions] = useState<AppPermission[]>(initialPermissions);
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addDesc, setAddDesc] = useState('');
  const [addScopeFor, setAddScopeFor] = useState<AppPermission['scopeFor']>(['for_individual']);
  const [addScopeLevel, setAddScopeLevel] = useState<AppPermission['scopeLevel']>(['assignable.byTeam']);
  const [addRules, setAddRules] = useState('');
  const [addStatus, setAddStatus] = useState('');
  const [addPending, setAddPending] = useState(false);

  const filteredPermissions = useMemo(() => {
    const filters = parsePermissionSearch(search);

    return [...permissions]
      .filter((permission) => {
        const nameHaystack = permission.name.toLowerCase();
        const plainHaystack = `${permission.name} ${permission.description ?? ''}`.toLowerCase();
        const matchesName = filters.nameTerms.every((term) => nameHaystack.includes(term));
        const matchesPlain = filters.plainTerms.every((term) => plainHaystack.includes(term));

        return matchesName && matchesPlain;
      })
      .sort((a, b) => {
        const result = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        return filters.sort === 'asc' ? result : -result;
      });
  }, [permissions, search]);

  const isValidName = (value: string) => value.trim().length > 0;

  const handleAdd = async () => {
    if (!canManage) return;
    const trimmed = addName.trim();
    if (!trimmed) return;
    if (!isValidName(trimmed)) {
      toast({
        variant: 'destructive',
        title: 'Invalid title',
        description: 'Permission title must include at least one visible character.',
      });
      return;
    }
    setAddPending(true);
    const result = await createAppPermission({
      appId,
      name: trimmed,
      description: addDesc || undefined,
      scopeFor: addScopeFor,
      scopeLevel: addScopeLevel,
      rules: addRules || undefined,
      status: addStatus || undefined,
    });
    setAddPending(false);

    if (!result.success || !result.permission) {
      toast({ variant: 'destructive', title: 'Failed', description: result.error || 'Could not create permission.' });
      return;
    }

    const createdPermission = result.permission;
    if (result.existing) {
      setAddOpen(false);
      redirectInApp(router, applicationHref(permissionDetailPath(createdPermission.id), appId, { mode, ...(workingProfile ? { workingProfile } : {}) }));
      return;
    }

    setPermissions((prev) => [...prev, createdPermission]);
    setAddName('');
    setAddDesc('');
    setAddScopeFor(['for_individual']);
    setAddScopeLevel(['assignable.byTeam']);
    setAddRules('');
    setAddStatus('');
    setAddOpen(false);
    toast({ title: 'Permission created' });
    redirectInApp(router, applicationHref(permissionDetailPath(createdPermission.id), appId, { mode, ...(workingProfile ? { workingProfile } : {}) }));
  };

  return (
    <>
      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search permissions... e.g. sort:asc&name:access"
      />

      <CardGroup>
        {canManage ? (
          <CardGroupItem
            className="cursor-pointer text-left"
            onClick={() => setAddOpen(true)}
          >
            <div className="flex w-full items-center gap-4">
              <Plus className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">New Permission</span>
                <span className="block text-sm text-muted-foreground">Add a permission to this application.</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </div>
          </CardGroupItem>
        ) : null}

        {filteredPermissions.length > 0 ? (
          filteredPermissions.map((permission) => {
            return (
              <CardGroupItem
                key={permission.id}
                href={applicationHref(permissionDetailPath(permission.id), appId, { mode, ...(workingProfile ? { workingProfile } : {}) })}
                className="items-start"
              >
                <div className="flex w-full min-w-0 items-start gap-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium leading-6">{permission.name}</p>
                    {permission.description ? (
                      <p className="text-sm text-muted-foreground">{permission.description}</p>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-1">
                      {permission.scopeFor.map((label) => (
                        <Badge key={label} variant="outline" className="text-xs">
                          {label}
                        </Badge>
                      ))}
                      {permission.scopeLevel.map((label) => (
                        <Badge key={label} variant="outline" className="text-xs">
                          {label}
                        </Badge>
                      ))}
                      {permission.status ? (
                        <Badge variant="outline" className="text-xs">
                          status:{permission.status}
                        </Badge>
                      ) : null}
                    </div>
                  <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                </div>
                </div>
              </CardGroupItem>
            );
          })
        ) : (
          <CardGroupItem className="justify-center text-center text-sm text-muted-foreground">
            {permissions.length === 0 ? 'No permissions defined yet.' : 'No permissions match your search.'}
          </CardGroupItem>
        )}
      </CardGroup>

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) {
            setAddName('');
            setAddDesc('');
            setAddScopeFor(['for_individual']);
            setAddScopeLevel(['assignable.byTeam']);
            setAddRules('');
            setAddStatus('');
          }
        }}
      >
        <DialogContent className="overflow-hidden">
          <DialogHeader>
            <DialogTitle>New Permission</DialogTitle>
            <DialogDescription>
              Enter a readable permission title. The technical permission ID is generated automatically from the application ID and title.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input value={addName} onChange={(event) => setAddName(event.target.value)} placeholder="Title, e.g. Orders Read" autoFocus />
            <Textarea value={addDesc} onChange={(event) => setAddDesc(event.target.value)} placeholder="Description (optional)" />
            <ScopeForSelector value={addScopeFor} onChange={setAddScopeFor} />
            <ScopeLevelSelector value={addScopeLevel} onChange={setAddScopeLevel} />
            <Input value={addRules} onChange={(event) => setAddRules(event.target.value)} placeholder="Rules (optional)" />
            <Input value={addStatus} onChange={(event) => setAddStatus(event.target.value)} placeholder="Status (optional)" />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button htmlType="button" type="outlined" variant="primary">Cancel</Button>
            </DialogClose>
            <Button variant="primary" type="solid" htmlType="button" onClick={handleAdd} disabled={addPending || !addName.trim() || !isValidName(addName)}>
              {addPending ? 'Adding...' : 'Add'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
