'use client';

import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { Button } from '@neup/components/ui/button';
import { Check, ShieldCheck } from '@/components/icons';
import { updateDirectMemberRole, type DirectMemberRoleUpdate } from '@/services/manage/access/access-management';

export const AssignmentWizardVisibilityContext = createContext<((isOpen: boolean) => void) | null>(null);

/** Shows the member role control and hides the other assignment cards while editing. */
export function MemberRoleEditor({
  parentAccountId,
  memberId,
  memberName,
  currentRole,
  actorRole,
  children,
}: {
  parentAccountId: string;
  memberId: string;
  memberName: string;
  currentRole: 'manager' | 'member' | 'assistant';
  actorRole: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [assignmentWizardOpen, setAssignmentWizardOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [selectedRole, setSelectedRole] = useState<DirectMemberRoleUpdate>(currentRole);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const roleOptions: Array<{ value: DirectMemberRoleUpdate; title: string; description: string }> = [
    { value: 'manager', title: 'Manager', description: 'Can manage the team and assign member roles.' },
    { value: 'member', title: 'Member', description: 'Keeps the current member access without manager controls.' },
  ];

  const handleRoleUpdate = () => {
    setError(null);
    startTransition(async () => {
      const result = await updateDirectMemberRole({ parentAccountId, memberId, role: selectedRole });
      if (!result.success) {
        setError(result.error || 'Failed to update this member role.');
        return;
      }
      setEditing(false);
      router.refresh();
    });
  };

  const handleCancel = () => {
    setSelectedRole(currentRole);
    setError(null);
    setEditing(false);
  };

  const memberRoleCard = (
    <CardGroupItem
      title="Update role assignment for this account."
      description={`${memberName} currently has the ${currentRole === 'manager' ? 'Manager' : 'Member'} role.`}
      iconKey="access"
      onClick={!editing ? () => {
        if (isPending) return;
        setSelectedRole(currentRole);
        setError(null);
        setEditing(true);
      } : undefined}
    />
  );

  return (
    <AssignmentWizardVisibilityContext.Provider value={setAssignmentWizardOpen}>
    <div className="grid gap-4">
      {editing && (
        <CardGroup>
          {memberRoleCard}
        </CardGroup>
      )}
      {editing && (
        <CardGroup>
          {roleOptions.map((role) => (
            <CardGroupItem
              key={role.value}
              title={role.title}
              description={role.value === currentRole ? `${role.description} Current role.` : role.description}
              onClick={() => !isPending && setSelectedRole(role.value)}
              ariaLabel={`${selectedRole === role.value ? 'Selected' : 'Select'} ${role.title} role`}
              leading={<span className="relative block h-12 w-12 shrink-0">
                <ShieldCheck className={`absolute inset-0 h-12 w-12 text-muted-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${selectedRole === role.value ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`} />
                <span className={`absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${selectedRole === role.value ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}>
                  <Check className="h-6 w-6" />
                </span>
              </span>}
            />
          ))}
        </CardGroup>
      )}
      {editing && (
        <div className="flex flex-wrap justify-start gap-2">
          <Button type="outlined" variant="danger" className="rounded-full" disabled={isPending} onClick={handleCancel} htmlType="button">
            Cancel Role Update
          </Button>
          <Button type="tinted" variant="primary" className="rounded-full" disabled={isPending || selectedRole === currentRole} onClick={handleRoleUpdate} htmlType="button">
            {isPending ? 'Updating…' : 'Update Role'}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!editing && <CardGroup>{!assignmentWizardOpen && memberRoleCard}{children}</CardGroup>}
    </div>
    </AssignmentWizardVisibilityContext.Provider>
  );
}

/** Shows the member role editor loading state. */
export function MemberRoleEditorSkeleton() {
  return <div className="grid gap-4" aria-busy="true"><div className="h-24 rounded-xl bg-muted/60" /><div className="h-32 rounded-xl bg-muted/40" /></div>;
}
