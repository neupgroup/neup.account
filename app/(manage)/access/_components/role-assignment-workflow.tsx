'use client';

import { useContext, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { Checkbox } from '@neup/components/ui/checkbox';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { Check, Loader2, ShieldCheck, X } from '@/components/icons';
import { useToast } from '@neup/core/hooks/useToast';
import { AssignmentWizardVisibilityContext } from './member-role-editor';
import {
  removeDirectMemberRole,
  updateDirectMemberAccess,
  type DirectAccessAssignableRole,
} from '@/services/manage/access/access-management';

type AssignmentMemberOption = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
};

type AssignmentAssetOption = {
  accountId: string;
  name: string;
  type: string;
  image?: string;
};

type ExistingRoleAssignment = {
  memberAccountId: string;
  assetAccountId: string | null;
  role: string;
};

type CurrentAssignmentRow = {
  accessId: string;
  memberAccountId: string;
  memberName: string;
  memberPhoto?: string;
  resourceName: string;
  resourceImage?: string;
  roleName: string;
};

type RoleAssignmentWorkflowProps = {
  title: string;
  ownerAccountId: string;
  ownerName: string;
  ownerImage?: string;
  members: AssignmentMemberOption[];
  assets: AssignmentAssetOption[];
  roles: DirectAccessAssignableRole[];
  existingAssignments: ExistingRoleAssignment[];
  currentAssignments: CurrentAssignmentRow[];
  initialMemberAccountIds: string[];
  initialAssetAccountIds: string[];
  canAssign: boolean;
  renderInCardGroup?: boolean;
  selectedAccountId?: string | null;
};

/** Renders the grouped loading state for the role assignment wizard. */
export function RoleAssignmentWorkflowSkeleton() {
  return <div className="grid gap-1" aria-busy="true" aria-label="Loading role assignment"><div className="h-16 rounded-t-2xl bg-muted/60" /><div className="h-16 bg-muted/60" /><div className="h-32 rounded-b-2xl bg-muted/60" /></div>;
}

/** Runs the member, asset, per-asset role, and confirmation steps in one component. */
export function RoleAssignmentWorkflow({
  title,
  ownerAccountId,
  ownerName,
  ownerImage,
  members,
  assets,
  roles,
  existingAssignments,
  currentAssignments,
  initialMemberAccountIds,
  initialAssetAccountIds,
  canAssign,
  renderInCardGroup = false,
  selectedAccountId = null,
}: RoleAssignmentWorkflowProps) {
  const router = useRouter();
  const setAssignmentWizardOpen = useContext(AssignmentWizardVisibilityContext);
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [assetStepIndex, setAssetStepIndex] = useState(0);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(initialMemberAccountIds);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(initialAssetAccountIds);
  const [roleIdsByAsset, setRoleIdsByAsset] = useState<Record<string, string[]>>(() => makeInitialRoleMap(existingAssignments, initialMemberAccountIds, initialAssetAccountIds));
  const [isPending, startTransition] = useTransition();

  const assetOptions = [
    { accountId: ownerAccountId, name: ownerName, type: 'Your Personal Account', image: ownerImage },
    ...assets,
  ];
  const currentAsset = assetOptions.find((asset) => asset.accountId === selectedAssetIds[assetStepIndex]);
  const wizardTitle = step === 1
    ? 'Choose members'
    : step === 2
      ? 'Choose assets'
      : step === 3
        ? `Select roles for ${currentAsset?.name ?? 'asset'}`
        : 'Confirm assignment';

  const openWizard = () => {
    setAssignmentWizardOpen?.(true);
    setSelectedMemberIds(initialMemberAccountIds);
    setSelectedAssetIds(initialAssetAccountIds);
    setRoleIdsByAsset(makeInitialRoleMap(existingAssignments, initialMemberAccountIds, initialAssetAccountIds));
    setAssetStepIndex(0);
    setStep(1);
    setIsEditing(true);
  };

  const closeWizard = () => {
    setIsEditing(false);
    setAssignmentWizardOpen?.(false);
  };

  const toggleMember = (memberAccountId: string) => {
    const nextMemberIds = selectedMemberIds.includes(memberAccountId)
      ? selectedMemberIds.filter((id) => id !== memberAccountId)
      : [...selectedMemberIds, memberAccountId];
    setSelectedMemberIds(nextMemberIds);
    setRoleIdsByAsset(Object.fromEntries(selectedAssetIds.map((assetAccountId) => [
      assetAccountId,
      getCommonRolesForMembers(existingAssignments, nextMemberIds, assetAccountId),
    ])));
  };

  const toggleAsset = (assetAccountId: string) => {
    const nextAssetIds = selectedAssetIds.includes(assetAccountId)
      ? selectedAssetIds.filter((id) => id !== assetAccountId)
      : [...selectedAssetIds, assetAccountId];
    setSelectedAssetIds(nextAssetIds);
    setRoleIdsByAsset(Object.fromEntries(nextAssetIds.map((id) => [
      id,
      roleIdsByAsset[id] ?? getCommonRolesForMembers(existingAssignments, selectedMemberIds, id),
    ])));
  };

  const toggleRole = (assetAccountId: string, roleId: string) => {
    setRoleIdsByAsset((current) => {
      const currentRoleIds = current[assetAccountId] ?? [];
      return {
        ...current,
        [assetAccountId]: currentRoleIds.includes(roleId)
          ? currentRoleIds.filter((id) => id !== roleId)
          : [...currentRoleIds, roleId],
      };
    });
  };

  const confirmAssignments = () => {
    if (selectedMemberIds.length === 0 || selectedAssetIds.length === 0) return;
    startTransition(async () => {
      for (const memberAccountId of selectedMemberIds) {
        for (const assetAccountId of selectedAssetIds) {
          const result = await updateDirectMemberAccess({
            memberAccountId,
            roles: (roleIdsByAsset[assetAccountId] ?? []).filter((role): role is 'member' | 'manager' | 'administrator' =>
              role === 'member' || role === 'manager' || role === 'administrator'),
            ...(assetAccountId === ownerAccountId ? {} : { assetAccountId }),
            selectedAccountId,
          });
          if (!result.success) {
            toast({ variant: 'destructive', title: 'Could not assign roles', description: result.error ?? 'An unexpected error occurred.' });
            return;
          }
        }
      }

      toast({ title: 'Role assignments updated', description: 'The selected roles were assigned to the selected members and assets.', className: 'bg-accent text-accent-foreground' });
      setIsEditing(false);
      setAssignmentWizardOpen?.(false);
      setStep(1);
      setAssetStepIndex(0);
      router.refresh();
    });
  };

  const goToNextStep = () => {
    if (step === 1) setStep(2);
    else if (step === 2) {
      setAssetStepIndex(0);
      setStep(3);
    } else if (step === 3 && assetStepIndex < selectedAssetIds.length - 1) {
      setAssetStepIndex((index) => index + 1);
    } else if (step === 3) setStep(4);
  };

  const goToPreviousStep = () => {
    if (step === 2) setStep(1);
    else if (step === 3 && assetStepIndex > 0) setAssetStepIndex((index) => index - 1);
    else if (step === 3) setStep(2);
    else if (step === 4) {
      setAssetStepIndex(Math.max(0, selectedAssetIds.length - 1));
      setStep(3);
    }
  };

  const roleCards = <CardGroup className="mt-2" gap={4}>
    {currentAssignments.length === 0 ? <CardGroupItem title="No roles assigned" description="There are no roles assigned to this member." /> : currentAssignments.map((assignment) => <CurrentAssignmentCard key={assignment.accessId} assignment={assignment} canRemove={canAssign} selectedAccountId={selectedAccountId} onRemoved={() => { toast({ title: 'Role removed', description: `${assignment.roleName} was removed from ${assignment.memberName}.`, className: 'bg-accent text-accent-foreground' }); router.refresh(); }} onError={(message) => toast({ variant: 'destructive', title: 'Could not remove role', description: message })} />)}
  </CardGroup>;

  const assignmentCards = <>
    <CardGroupItem
      title={title}
      description="Manage the access roles assigned to this member and the account assets they can use."
      icon={ShieldCheck}
      onClick={openWizard}
      className="cursor-pointer font-medium"
    />
    {roleCards}
  </>;

  return <div className={renderInCardGroup && !isEditing ? 'contents' : 'grid gap-4'}>
    {isEditing && step === 1 ? <>
      <CardGroup><CardGroupItem title={wizardTitle} icon={ShieldCheck} /></CardGroup>
      {members.length > 0 ? <CardGroup className="w-full">
            {members.map((member) => {
              const isSelected = selectedMemberIds.includes(member.accountId);
              return <CardGroupItem
                key={member.accountId}
                title={member.displayName}
                description="Member"
                onClick={() => { if (!isPending) toggleMember(member.accountId); }}
                ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${member.displayName}`}
                leading={<span className="relative block h-12 w-12 shrink-0">
                  <LetterDisplayImage src={member.accountPhoto} displayName={member.displayName} alt={member.displayName} imageClassName="object-cover" className={`absolute inset-0 h-12 w-12 rounded-full ring-1 ring-border/60 transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`} />
                  <span className={`absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Check className="h-6 w-6" /></span>
                </span>}
                className={`cursor-pointer selection-outline-fade${isSelected ? ' selection-outline-active' : ''}${isPending ? ' pointer-events-none opacity-60' : ''}`}
              />;
            })}
          </CardGroup> : <p className="text-sm text-muted-foreground">No active members are available.</p>}
      <WizardActions onCancel={closeWizard} onNext={goToNextStep} nextLabel="Choose Assets" nextDisabled={selectedMemberIds.length === 0 || isPending} />
    </> : isEditing && step === 2 ? <>
      <CardGroup><CardGroupItem title={wizardTitle} icon={ShieldCheck} /></CardGroup>
      {assetOptions.length > 0 ? <CardGroup className="w-full">
        {assetOptions.map((asset) => {
          const isSelected = selectedAssetIds.includes(asset.accountId);
          return <CardGroupItem
            key={asset.accountId}
            title={asset.name}
            description={asset.type}
            onClick={() => { if (!isPending) toggleAsset(asset.accountId); }}
            ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${asset.name}`}
            leading={<span className="relative block h-12 w-12 shrink-0">
              <LetterDisplayImage src={asset.image} displayName={asset.name} alt={asset.name} imageClassName="object-cover" className={`absolute inset-0 h-12 w-12 rounded-full ring-1 ring-border/60 transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`} />
              <span className={`absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Check className="h-6 w-6" /></span>
            </span>}
            className={`cursor-pointer selection-outline-fade${isSelected ? ' selection-outline-active' : ''}${isPending ? ' pointer-events-none opacity-60' : ''}`}
          />;
        })}
      </CardGroup> : <p className="text-sm text-muted-foreground">No active assets are available.</p>}
      <WizardActions onBack={goToPreviousStep} backLabel="Back to Members" onNext={goToNextStep} nextLabel="Choose Permissions" nextDisabled={selectedAssetIds.length === 0 || isPending} />
    </> : isEditing ? <CardGroup>
    <CardGroupItem title={wizardTitle} icon={ShieldCheck} />
    {step === 3 && currentAsset && <CardGroupItem>
      <div className="grid w-full gap-4">
        <p className="text-sm text-muted-foreground">Asset {assetStepIndex + 1} of {selectedAssetIds.length}. These roles apply to every selected member.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {roles.map((role) => <SelectionCheckbox key={role.role} checked={(roleIdsByAsset[currentAsset.accountId] ?? []).includes(role.role)} disabled={isPending} onChange={() => toggleRole(currentAsset.accountId, role.role)} title={role.name} detail="Role" />)}
          {roles.length === 0 && <p className="text-sm text-muted-foreground">No assignable roles are available.</p>}
        </div>
        <WizardActions onBack={goToPreviousStep} backLabel={assetStepIndex > 0 ? 'Back to Previous Asset' : 'Back to Assets'} onNext={goToNextStep} nextLabel={assetStepIndex < selectedAssetIds.length - 1 ? 'Next asset' : 'Review'} />
      </div>
    </CardGroupItem>}

    {step === 4 && <CardGroupItem>
      <div className="grid w-full gap-4">
        <p className="text-sm text-muted-foreground">Review the role set for each selected asset before assigning.</p>
        <div className="grid gap-2">
          {selectedAssetIds.map((assetAccountId) => {
            const asset = assetOptions.find((option) => option.accountId === assetAccountId);
            const selectedRoles = roles.filter((role) => (roleIdsByAsset[assetAccountId] ?? []).includes(role.role));
            return <div key={assetAccountId} className="rounded-lg border border-border/70 p-3">
              <p className="font-medium">{asset?.name ?? 'Asset'}</p>
              <p className="mb-2 text-xs text-muted-foreground">{selectedRoles.length > 0 ? selectedRoles.map((role) => role.name).join(' · ') : 'No roles; existing assignments on this asset will be removed.'}</p>
              <p className="text-xs text-muted-foreground">{selectedMemberIds.map((memberId) => members.find((member) => member.accountId === memberId)?.displayName ?? memberId).join(', ')}</p>
            </div>;
          })}
        </div>
        {!canAssign && <p className="text-sm text-muted-foreground">You can view this assignment, but you do not have permission to update it.</p>}
        <WizardActions onBack={goToPreviousStep} backLabel="Back to Permissions" onConfirm={confirmAssignments} confirmDisabled={!canAssign || isPending} confirming={isPending} />
      </div>
    </CardGroupItem>}
    </CardGroup> : renderInCardGroup ? assignmentCards : <CardGroup>{assignmentCards}</CardGroup>}
  </div>;
}

/** Creates the common current role set for selected members on one asset. */
function getCommonRolesForMembers(assignments: ExistingRoleAssignment[], memberAccountIds: string[], assetAccountId: string) {
  if (memberAccountIds.length === 0) return [];
  const roleSets = memberAccountIds.map((memberAccountId) => new Set(assignments
    .filter((assignment) => assignment.memberAccountId === memberAccountId && assignment.assetAccountId === assetAccountId)
    .map((assignment) => assignment.role)));
  return Array.from(roleSets[0]).filter((roleId) => roleSets.every((roleSet) => roleSet.has(roleId)));
}

/** Builds the initial role selection for every asset shown in step three. */
function makeInitialRoleMap(assignments: ExistingRoleAssignment[], memberAccountIds: string[], assetAccountIds: string[]) {
  return Object.fromEntries(assetAccountIds.map((assetAccountId) => [
    assetAccountId,
    getCommonRolesForMembers(assignments, memberAccountIds, assetAccountId),
  ]));
}

/** Renders a checkbox row used by the member, asset, and role steps. */
function SelectionCheckbox({ checked, disabled, onChange, title, detail }: { checked: boolean; disabled: boolean; onChange: () => void; title: string; detail: string }) {
  return <label className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border-2 px-3 py-3 transition-[border-color,background-color] duration-200 ease-out motion-reduce:transition-none hover:bg-muted/40 selection-outline-fade${checked ? ' selection-outline-active border-primary bg-primary/5' : ' border-border/70'}`}>
    <Checkbox checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5" />
    <span className="min-w-0"><span className="block truncate text-sm font-medium">{title}</span><span className="block text-xs text-muted-foreground">{detail}</span></span>
  </label>;
}

/** Renders previous, next, confirm, and cancel controls for wizard stages. */
function WizardActions({ onBack, backLabel = 'Back', onCancel, onNext, nextLabel, nextDisabled, onConfirm, confirmDisabled, confirming }: {
  onBack?: () => void;
  backLabel?: string;
  onCancel?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirming?: boolean;
}) {
  return <div className="flex flex-wrap items-center gap-2">
      {onCancel && <Button type="outlined" variant="tertiary" htmlType="button" onClick={onCancel} disabled={confirming} className="rounded-full">Cancel Assignments</Button>}
      {onBack && <Button type="outlined" variant="tertiary" htmlType="button" onClick={onBack} disabled={confirming} className="rounded-full">{backLabel}</Button>}
      {onNext && <Button type="solid" variant="primary" htmlType="button" onClick={onNext} disabled={nextDisabled} className="rounded-full">{nextLabel}</Button>}
      {onConfirm && <Button type="solid" variant="primary" htmlType="button" onClick={onConfirm} disabled={confirmDisabled} preIcon={confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined} className="rounded-full">{confirming ? 'Assigning…' : 'Confirm'}</Button>}
  </div>;
}

/** Renders one existing grant with the member and asset images paired in one avatar. */
function CurrentAssignmentCard({ assignment, canRemove, selectedAccountId, onRemoved, onError }: {
  assignment: CurrentAssignmentRow;
  canRemove: boolean;
  selectedAccountId: string | null;
  onRemoved: () => void;
  onError: (message: string) => void;
}) {
  const [isPending, startTransition] = useTransition();

  const handleRemove = () => startTransition(async () => {
    const result = await removeDirectMemberRole({ accessId: assignment.accessId, memberAccountId: assignment.memberAccountId, selectedAccountId });
    if (result.success) onRemoved();
    else onError(result.error ?? 'An unexpected error occurred.');
  });

  return <CardGroupItem className="items-center">
    <span className="relative block h-[3.125rem] w-[5.1875rem] shrink-0" aria-label={`${assignment.memberName} @ ${assignment.resourceName}`}>
      <span className="absolute right-0 top-0 z-0 flex h-[3.125rem] w-[3.125rem] items-center justify-center rounded-full bg-card p-[3px]">
        <LetterDisplayImage src={assignment.resourceImage} displayName={assignment.resourceName} alt={assignment.resourceName} fontSize="0.8rem" imageClassName="object-cover" className="h-11 w-11 rounded-full ring-1 ring-border/60" />
      </span>
      <span className="absolute left-0 top-0 z-10 flex h-[3.125rem] w-[3.125rem] items-center justify-center rounded-full bg-card p-[3px]">
        <LetterDisplayImage src={assignment.memberPhoto} displayName={assignment.memberName} alt={assignment.memberName} fontSize="0.9rem" imageClassName="object-cover" className="h-11 w-11 rounded-full ring-1 ring-border/60" />
      </span>
    </span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{assignment.memberName}</span><span className="block truncate text-sm text-muted-foreground">{assignment.resourceName}<span className="px-1.5">·</span><span className="font-medium text-foreground">{assignment.roleName}</span></span></span>
    {canRemove && <Button htmlType="button" type="ghost" variant="danger" onClick={handleRemove} disabled={isPending} aria-label={`Remove ${assignment.roleName} from ${assignment.memberName}`} className="h-8 shrink-0 gap-1 px-2">
      {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}<span className="hidden sm:inline">Remove</span>
    </Button>}
  </CardGroupItem>;
}
