'use client';

/*
::neup.documentation::application-role-detail-editor
::title Application Role Detail Editor

Edits a role's permissions and metadata, including `scope_for` and `scope_level`.

::public

This component powers the role detail page where managers adjust permission membership, default-role state, and the role's scope policy.

::public end

::end
*/

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@neup/core/hooks/useToast';
import { BackButton } from '@neup/components/elements/backButton';
import { Button } from '@neup/components/ui/button';
import { Badge } from '@neup/components/ui/badge';
import { Input } from '@neup/components/ui/input';
import { Checkbox } from '@neup/components/ui/checkbox';
import {
  deleteAppRole,
  setAppDefaultRole,
  updateAppRole,
  type AppPermission,
  type AppRole,
} from '@/services/applications/authz-manage';
import { redirectInApp } from '@neup/core/helpers/link/navigation';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';
import { isBuiltInApplicationManagementPermissionName } from '@/services/applications/permission-definitions';
import { AuthzDefinitionSelector } from './authz-definition-selector';
import type { ApplicationAuthzDefinitionOption } from '@/services/applications/authz-config';
import {
  AUTHZ_SCOPE_FOR_META,
  AUTHZ_SCOPE_LEVEL_META,
  getCompatibleRolePermissionScopePairs,
  type AuthzScopeLevel,
} from '@/services/applications/authz-scope-policy';
import { ScopeForSelector, ScopeLevelSelector } from './authz-scope-policy-selector';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

type Props = {
  appId: string;
  role: AppRole;
  permissions: AppPermission[];
  defaultRoleId: string | null;
  canManage: boolean;
  applicableForOptions: ApplicationAuthzDefinitionOption[];
  mode?: string;
  workingProfile?: string;
  editingInfo?: boolean;
};

export function RoleDetailEditor({
  appId,
  role,
  permissions,
  defaultRoleId: initialDefaultRoleId,
  canManage,
  applicableForOptions,
  mode,
  workingProfile: initialWorkingProfile,
  editingInfo = false,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workingProfile = initialWorkingProfile || searchParams.get('workingProfile')?.trim();
  const { toast } = useToast();
  const [description, setDescription] = useState(role.description ?? '');
  const [scopeFor, setScopeFor] = useState(role.scopeFor);
  const [scopeLevel, setScopeLevel] = useState<AuthzScopeLevel[]>([role.scopeLevel]);
  const [applicableFor, setApplicableFor] = useState<string[]>(role.applicableFor);
  const [permissionIds, setPermissionIds] = useState<string[]>(() => {
    const idsFromRole = role.permissions
      .map((permission) => permission.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    const namesFromRole = new Set(
      role.permissions
        .map((permission) => permission.name)
        .filter((name): name is string => typeof name === 'string' && name.length > 0),
    );

    const idsFromNames = permissions
      .filter((permission) => namesFromRole.has(permission.name))
      .map((permission) => permission.id);

    return Array.from(new Set([...idsFromRole, ...idsFromNames]));
  });
  const [search, setSearch] = useState('');
  const [savePending, setSavePending] = useState(false);
  const [defaultRoleId, setDefaultRoleId] = useState<string | null>(initialDefaultRoleId);
  const [defaultPending, setDefaultPending] = useState(false);
  const [deletePending, setDeletePending] = useState(false);

  const selectedSet = useMemo(() => new Set(permissionIds), [permissionIds]);
  const activeScopeLevel = scopeLevel[0] ?? role.scopeLevel;

  const permissionCompatibility = useMemo(() => {
    return new Map(
      permissions.map((permission) => {
        const matchingPairs = getCompatibleRolePermissionScopePairs({
          roleScopeFor: scopeFor,
          roleScopeLevel: activeScopeLevel,
          permissionScopeFor: permission.scopeFor,
          permissionScopeLevels: permission.scopeLevel,
        });

        return [permission.id, matchingPairs.length > 0] as const;
      }),
    );
  }, [activeScopeLevel, permissions, scopeFor]);

  useEffect(() => {
    setPermissionIds((current) => current.filter((id) => permissionCompatibility.get(id) !== false));
  }, [permissionCompatibility]);

  const visiblePermissions = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = permissions.filter((permission) => {
      if (!query) return true;
      const haystack = `${permission.name} ${permission.description || ''}`.toLowerCase();
      return haystack.includes(query);
    });

    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [permissions, search]);

  const isDefaultRole = defaultRoleId === role.id;
  const isSystemRole = appId === 'neup.account' && (role.id === 'application.owner' || role.id === 'application.manage');

  const handleSave = async () => {
    setSavePending(true);
    const result = await updateAppRole({
      appId,
      roleId: role.id,
      description: description || undefined,
      scopeFor,
      scopeLevel: scopeLevel[0],
      applicableFor,
      permissionIds,
    });
    setSavePending(false);

    if (!result.success) {
      toast({ variant: 'destructive', title: 'Failed', description: result.error || 'Could not update role.' });
      return;
    }

    toast({ title: 'Role updated' });
    redirectInApp(
      router,
      applicationHref(`/application/roles/${role.id}`, appId, { ...(mode ? { mode } : {}), ...(workingProfile ? { workingProfile } : {}) }),
    );
  };

  const handleDefaultRole = async () => {
    setDefaultPending(true);
    const result = await setAppDefaultRole({ appId, roleId: isDefaultRole ? null : role.id });
    setDefaultPending(false);

    if (!result.success) {
      toast({ variant: 'destructive', title: 'Failed', description: result.error || 'Could not set default role.' });
      return;
    }

    setDefaultRoleId(isDefaultRole ? null : role.id);
    toast({ title: 'Default role updated' });
    router.refresh();
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(`Delete the role "${role.name}"?\n\nThis action cannot be undone.`);
    if (!confirmed) return;

    setDeletePending(true);
    const result = await deleteAppRole({ appId, roleId: role.id });
    setDeletePending(false);

    if (!result.success) {
      toast({ variant: 'destructive', title: 'Failed', description: result.error || 'Could not delete role.' });
      return;
    }

    toast({ title: 'Role deleted' });
    redirectInApp(router, applicationHref('/application/roles', appId, { ...(mode ? { mode } : { mode: 'root' }), ...(workingProfile ? { workingProfile } : {}) }));
  };

  if (editingInfo) {
    return (
      <CardGroup>
      <CardGroupItem className="items-start">
      <div className="grid w-full gap-3">
        <div>
          <h2 className="text-lg font-semibold leading-7">Role details</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Role title is fixed after creation. Description, scope policy, and applicable targets can be updated here.
          </p>
        </div>
        <Input value={role.name} disabled aria-label="Role title" />
        <Input
          value={description}
          disabled={!canManage || isSystemRole}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Description (optional)"
        />
        <ScopeForSelector value={scopeFor} onChange={setScopeFor} disabled={!canManage || isSystemRole} />
        <ScopeLevelSelector value={scopeLevel} onChange={(value) => setScopeLevel([value[0] ?? role.scopeLevel])} allowMultiple={false} disabled={!canManage || isSystemRole} />
        <AuthzDefinitionSelector
          label="Applicable for"
          description="Choose the configured applicable-for targets for this role."
          options={applicableForOptions}
          value={applicableFor}
          onChange={setApplicableFor}
          disabled={!canManage || isSystemRole}
          emptyLabel="No applicable-for definitions configured on the application configuration page."
        />
        {isSystemRole ? (
          <p className="text-xs text-muted-foreground">
            This is a system-managed role for the authz app and cannot be edited here.
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            type="outlined" variant="primary"
            onClick={() => redirectInApp(router, applicationHref(`/application/roles/${role.id}`, appId, { ...(mode ? { mode } : {}), ...(workingProfile ? { workingProfile } : {}) }))}
           htmlType="button">
            Cancel
          </Button>
          <Button variant="primary" type="solid" onClick={handleSave} disabled={savePending || !canManage || isSystemRole} htmlType="button">
            {savePending ? 'Saving...' : 'Save Role'}
          </Button>
        </div>
      </div>
      </CardGroupItem>
      </CardGroup>
    );
  }

  return (
    <div className="grid gap-4">
      <CardGroup>
      <CardGroupItem className="items-start">
      <div className="grid w-full gap-2">
        <Input
          placeholder="Search permissions..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Selected: {permissionIds.length} of {permissions.length}
        </p>
        {permissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No permissions defined yet.</p>
        ) : (
          <CardGroup className="w-full">
            {visiblePermissions.map((permission) => {
              const isChecked = selectedSet.has(permission.id);
              const isSystemPermission = appId === 'neup.account' && isBuiltInApplicationManagementPermissionName(permission.name);
              const isLockedSystemAssignment = isSystemRole && isSystemPermission;
              const isCompatible = permissionCompatibility.get(permission.id) !== false;
              const isDisabled = !canManage || isSystemRole || !isCompatible;

              return (
                <CardGroupItem
                  key={permission.id}
                  className={`items-start ${
                    isDisabled
                      ? 'cursor-not-allowed text-muted-foreground'
                      : ''
                  }`}
                >
                <label className={`flex w-full items-start gap-3 ${isDisabled ? 'cursor-not-allowed text-muted-foreground' : 'cursor-pointer'}`}>
                  <Checkbox
                    checked={isChecked}
                    disabled={isDisabled}
                    onCheckedChange={() =>
                      setPermissionIds((prev) =>
                        prev.includes(permission.id)
                          ? prev.filter((id) => id !== permission.id)
                          : [...prev, permission.id],
                      )
                    }
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`truncate text-base font-medium leading-6 ${isDisabled ? 'text-muted-foreground' : 'text-foreground'}`}>
                        {permission.name}
                        {isLockedSystemAssignment ? ' (Sys)' : ''}
                      </p>
                    </div>
                    {permission.description ? (
                      <p className="text-sm text-muted-foreground">
                        {permission.description}
                      </p>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-1">
                      {permission.scopeFor.map((value) => (
                        <Badge key={value} variant="outline" className={`text-xs ${isDisabled ? 'opacity-70' : ''}`}>
                          {AUTHZ_SCOPE_FOR_META[value]?.label ?? value}
                        </Badge>
                      ))}
                      {permission.scopeLevel.map((value) => (
                        <Badge key={value} variant="outline" className={`text-xs ${isDisabled ? 'opacity-70' : ''}`}>
                          {AUTHZ_SCOPE_LEVEL_META[value]?.label ?? value}
                        </Badge>
                      ))}
                    </div>
                    {!isCompatible ? (
                      <p className="text-xs text-muted-foreground">
                        This permission cannot be selected because its scope_for / scope_level does not match this role.
                      </p>
                    ) : null}
                  </div>
                </label>
                </CardGroupItem>
              );
            })}
          </CardGroup>
        )}
      </div>
      </CardGroupItem>
      </CardGroup>

      <CardGroup>
      <CardGroupItem className="items-start">
      <div className="grid w-full gap-3">
        <div>
          <h2 className="text-lg font-semibold leading-7">Default role</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {isDefaultRole
              ? 'New application connections are created with this role.'
              : 'Make this the role used when new application connections are created.'}
          </p>
        </div>
        <div>
          <Button
            htmlType="button"
            type={isDefaultRole ? 'outlined' : 'tinted'} variant="primary"
            onClick={handleDefaultRole}
            disabled={defaultPending || !canManage}
          >
            {defaultPending ? 'Saving...' : isDefaultRole ? 'Clear Default' : 'Set Default'}
          </Button>
        </div>
      </div>
      </CardGroupItem>

      <CardGroupItem className="items-start">
      <div className="grid w-full gap-3">
        <div>
          <h2 className="text-lg font-semibold leading-7 text-destructive">Delete role</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Remove this role from the application. This action cannot be undone.
          </p>
        </div>
        <div>
          <Button htmlType="button" type="solid" variant="danger" onClick={handleDelete} disabled={deletePending || !canManage || isSystemRole}>
            {deletePending ? 'Deleting...' : 'Delete Role'}
          </Button>
        </div>
      </div>
      </CardGroupItem>
      </CardGroup>

      <div className="flex justify-end gap-2">
        <BackButton backsTo={applicationHref('/application/roles', appId, { ...(mode ? { mode } : { mode: 'root' }), ...(workingProfile ? { workingProfile } : {}) })} className="mr-auto" />
        <Button
          htmlType="button"
          type="outlined" variant="primary"
          onClick={() => redirectInApp(router, applicationHref(`/application/roles/${role.id}/edit`, appId, { ...(mode ? { mode } : {}), ...(workingProfile ? { workingProfile } : {}) }))}
        >
          Edit info
        </Button>
        <Button variant="primary" type="solid" onClick={handleSave} disabled={savePending || !canManage || isSystemRole} htmlType="button">
          {savePending ? 'Saving...' : 'Save Role'}
        </Button>
      </div>
    </div>
  );
}
