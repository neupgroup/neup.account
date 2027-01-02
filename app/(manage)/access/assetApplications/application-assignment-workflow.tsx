'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { Checkbox } from '@neup/components/ui/checkbox';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { Check, Loader2, ShieldCheck } from '@/components/icons';
import { useToast } from '@neup/core/hooks/useToast';
import { updateApplicationMemberAccess, type ApplicationAccessAssignableRole } from '@/services/manage/access/access-management';

type ApplicationAssignmentMember = {
  accountId: string;
  displayName: string;
  accountPhoto?: string;
};

type ExistingApplicationAssignment = {
  memberAccountId: string;
  roleId: string;
};

type AssignmentApplication = {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  roles: ApplicationAccessAssignableRole[];
  existingAssignments: ExistingApplicationAssignment[];
};

type ApplicationAssignmentWorkflowProps = {
  applications: AssignmentApplication[];
  members: ApplicationAssignmentMember[];
  initialApplicationIds: string[];
  selectedAccountId: string;
  canAssign: boolean;
};

/** Renders a loading skeleton for the application assignment wizard. */
export function ApplicationAssignmentWorkflowSkeleton() {
  return <div className="grid gap-1" aria-busy="true" aria-label="Loading application assignment"><div className="h-16 rounded-t-2xl bg-muted/60" /><div className="h-16 bg-muted/60" /><div className="h-32 rounded-b-2xl bg-muted/60" /></div>;
}

/** Runs the account, application, role, and confirmation steps for group application access. */
export function ApplicationAssignmentWorkflow({
  applications,
  members,
  initialApplicationIds,
  selectedAccountId,
  canAssign,
}: ApplicationAssignmentWorkflowProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [applicationStepIndex, setApplicationStepIndex] = useState(0);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selectedApplicationIds, setSelectedApplicationIds] = useState<string[]>(initialApplicationIds);
  const [roleIdsByApplication, setRoleIdsByApplication] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();

  const currentApplication = applications.find((application) => application.id === selectedApplicationIds[applicationStepIndex]);
  const stepTitle = step === 1
    ? 'Choose accounts'
    : step === 2
      ? 'Choose applications'
      : step === 3
        ? `Select roles for ${currentApplication?.name ?? 'application'}`
        : 'Confirm assignment';

  const toggleMember = (accountId: string) => {
    const nextMemberIds = selectedMemberIds.includes(accountId)
      ? selectedMemberIds.filter((id) => id !== accountId)
      : [...selectedMemberIds, accountId];
    setSelectedMemberIds(nextMemberIds);
    setRoleIdsByApplication(Object.fromEntries(selectedApplicationIds.map((applicationId) => [
      applicationId,
      getCommonApplicationRoles(applications, nextMemberIds, applicationId),
    ])));
  };

  const toggleApplication = (applicationId: string) => {
    const nextApplicationIds = selectedApplicationIds.includes(applicationId)
      ? selectedApplicationIds.filter((id) => id !== applicationId)
      : [...selectedApplicationIds, applicationId];
    setSelectedApplicationIds(nextApplicationIds);
    setRoleIdsByApplication((current) => Object.fromEntries(nextApplicationIds.map((id) => [
      id,
      current[id] ?? getCommonApplicationRoles(applications, selectedMemberIds, id),
    ])));
  };

  const toggleRole = (applicationId: string, roleId: string) => {
    setRoleIdsByApplication((current) => ({
      ...current,
      [applicationId]: toggleValue(current[applicationId] ?? [], roleId),
    }));
  };

  const confirmAssignments = () => {
    if (!canAssign || selectedMemberIds.length === 0 || selectedApplicationIds.length === 0) return;
    startTransition(async () => {
      for (const applicationId of selectedApplicationIds) {
        const result = await updateApplicationMemberAccess({
          applicationId,
          assignments: selectedMemberIds.map((memberAccountId) => ({
            memberAccountId,
            roleIds: roleIdsByApplication[applicationId] ?? [],
          })),
          selectedAccountId,
        });
        if (!result.success) {
          toast({ variant: 'destructive', title: 'Could not update application access', description: result.error ?? 'An unexpected error occurred.' });
          return;
        }
      }

      toast({ title: 'Application access updated', description: 'Roles were assigned to the selected accounts and applications.', className: 'bg-accent text-accent-foreground' });
      router.refresh();
      setStep(1);
    });
  };

  const goToNextStep = () => {
    if (step === 1) setStep(2);
    else if (step === 2) {
      setApplicationStepIndex(0);
      setStep(3);
    } else if (step === 3 && applicationStepIndex < selectedApplicationIds.length - 1) {
      setApplicationStepIndex((index) => index + 1);
    } else if (step === 3) setStep(4);
  };

  const goToPreviousStep = () => {
    if (step === 2) setStep(1);
    else if (step === 3 && applicationStepIndex > 0) setApplicationStepIndex((index) => index - 1);
    else if (step === 3) setStep(2);
    else if (step === 4) {
      setApplicationStepIndex(Math.max(0, selectedApplicationIds.length - 1));
      setStep(3);
    }
  };

  return <CardGroup>
    <CardGroupItem title={stepTitle} icon={ShieldCheck} />
    {step === 1 ? <>
      {members.length > 0 ? members.map((member) => {
        const isSelected = selectedMemberIds.includes(member.accountId);
        return <CardGroupItem
          key={member.accountId}
          title={member.displayName}
          description="Group account"
          onClick={() => { if (!isPending && canAssign) toggleMember(member.accountId); }}
          ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${member.displayName}`}
          leading={<span className="relative block h-12 w-12 shrink-0">
            <LetterDisplayImage src={member.accountPhoto} displayName={member.displayName} alt={member.displayName} imageClassName={`absolute inset-0 h-12 w-12 rounded-full object-cover ring-1 ring-border/60 transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`} />
            <span className={`absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Check className="h-6 w-6" /></span>
          </span>}
          className={`cursor-pointer selection-outline-fade${isSelected ? ' selection-outline-active' : ''}${isPending || !canAssign ? ' pointer-events-none opacity-60' : ''}`}
        />;
      }) : <CardGroupItem title="No active members" description="No assignable active accounts were found in this application’s group." />}
      {!canAssign ? <CardGroupItem title="View only" description="Only the group owner or a manager can assign application roles." /> : null}
      <WizardActions onNext={goToNextStep} nextLabel="Choose Applications" nextDisabled={!canAssign || selectedMemberIds.length === 0 || isPending} />
    </> : null}

    {step === 2 ? <>
      {applications.length > 0 ? applications.map((application) => {
        const isSelected = selectedApplicationIds.includes(application.id);
        return <CardGroupItem
          key={application.id}
          title={application.name}
          description={application.description || 'Application'}
          onClick={() => { if (!isPending && canAssign) toggleApplication(application.id); }}
          ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${application.name}`}
          leading={<span className="relative block h-12 w-12 shrink-0">
            <LetterDisplayImage src={application.icon} displayName={application.name} alt={`${application.name} icon`} imageClassName={`absolute inset-0 h-12 w-12 rounded-full object-cover ring-1 ring-border/60 transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`} />
            <span className={`absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 ease-out motion-reduce:transition-none ${isSelected ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Check className="h-6 w-6" /></span>
          </span>}
          className={`cursor-pointer selection-outline-fade${isSelected ? ' selection-outline-active' : ''}${isPending || !canAssign ? ' pointer-events-none opacity-60' : ''}`}
        />;
      }) : <CardGroupItem title="No applications available" description="This group has no applications to assign." />}
      <WizardActions onBack={goToPreviousStep} backLabel="Back to Accounts" onNext={goToNextStep} nextLabel="Choose Roles" nextDisabled={!canAssign || selectedApplicationIds.length === 0 || isPending} />
    </> : null}

    {step === 3 && currentApplication ? <CardGroupItem>
      <div className="grid w-full gap-4">
        <p className="text-sm text-muted-foreground">Application {applicationStepIndex + 1} of {selectedApplicationIds.length}. These roles apply to every selected account.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {currentApplication.roles.map((role) => <SelectionCheckbox
            key={role.id}
            checked={(roleIdsByApplication[currentApplication.id] ?? []).includes(role.id)}
            disabled={!canAssign || isPending}
            onChange={() => toggleRole(currentApplication.id, role.id)}
            title={role.name}
            detail={role.description ?? 'Application role'}
          />)}
          {currentApplication.roles.length === 0 ? <p className="text-sm text-muted-foreground">No assignable roles are available for this application.</p> : null}
        </div>
        <WizardActions onBack={goToPreviousStep} backLabel={applicationStepIndex > 0 ? 'Back to Previous Application' : 'Back to Applications'} onNext={goToNextStep} nextLabel={applicationStepIndex < selectedApplicationIds.length - 1 ? 'Next Application' : 'Review'} />
      </div>
    </CardGroupItem> : null}

    {step === 4 ? <CardGroupItem>
      <div className="grid w-full gap-4">
        <p className="text-sm text-muted-foreground">Review each application’s role set before assigning.</p>
        <div className="grid gap-2">
          {selectedApplicationIds.map((applicationId) => {
            const application = applications.find((item) => item.id === applicationId);
            const selectedRoles = application?.roles.filter((role) => (roleIdsByApplication[applicationId] ?? []).includes(role.id)) ?? [];
            return <div key={applicationId} className="rounded-lg border border-border/70 p-3">
              <p className="font-medium">{application?.name ?? 'Application'}</p>
              <p className="mb-2 text-xs text-muted-foreground">{selectedRoles.length > 0 ? selectedRoles.map((role) => role.name).join(' · ') : 'No roles; existing assignments for this application will be removed from selected accounts.'}</p>
              <p className="text-xs text-muted-foreground">{selectedMemberIds.map((memberId) => members.find((member) => member.accountId === memberId)?.displayName ?? memberId).join(', ')}</p>
            </div>;
          })}
        </div>
        <WizardActions onBack={goToPreviousStep} backLabel="Back to Roles" onConfirm={confirmAssignments} confirmDisabled={!canAssign || isPending} confirming={isPending} />
      </div>
    </CardGroupItem> : null}
  </CardGroup>;
}

/** Builds roles shared by every selected account for one application. */
function getCommonApplicationRoles(applications: AssignmentApplication[], memberIds: string[], applicationId: string) {
  if (memberIds.length === 0) return [];
  const application = applications.find((item) => item.id === applicationId);
  if (!application) return [];
  const roleSets = memberIds.map((memberId) => new Set(application.existingAssignments
    .filter((assignment) => assignment.memberAccountId === memberId)
    .map((assignment) => assignment.roleId)));
  return Array.from(roleSets[0]).filter((roleId) => roleSets.every((roleSet) => roleSet.has(roleId)));
}

/** Toggles one ID in a selected value list. */
function toggleValue(values: string[], value: string) {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}

/** Renders one role selection row. */
function SelectionCheckbox({ checked, disabled, onChange, title, detail }: { checked: boolean; disabled: boolean; onChange: () => void; title: string; detail: string }) {
  return <label className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border-2 px-3 py-3 transition-[border-color,background-color] duration-200 ease-out motion-reduce:transition-none hover:bg-muted/40 selection-outline-fade${checked ? ' selection-outline-active border-primary bg-primary/5' : ' border-border/70'}`}>
    <Checkbox checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5" />
    <span className="min-w-0"><span className="block truncate text-sm font-medium">{title}</span><span className="block text-xs text-muted-foreground">{detail}</span></span>
  </label>;
}

/** Renders previous, next, and confirm controls for wizard stages. */
function WizardActions({ onBack, backLabel = 'Back', onNext, nextLabel, nextDisabled, onConfirm, confirmDisabled, confirming }: {
  onBack?: () => void;
  backLabel?: string;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirming?: boolean;
}) {
  return <div className="flex flex-wrap items-center gap-2">
    {onBack ? <Button type="outlined" variant="tertiary" htmlType="button" onClick={onBack} disabled={confirming} className="rounded-full">{backLabel}</Button> : null}
    {onNext ? <Button type="solid" variant="primary" htmlType="button" onClick={onNext} disabled={nextDisabled} className="rounded-full">{nextLabel}</Button> : null}
    {onConfirm ? <Button type="solid" variant="primary" htmlType="button" onClick={onConfirm} disabled={confirmDisabled} preIcon={confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined} className="rounded-full">{confirming ? 'Assigning…' : 'Confirm'}</Button> : null}
  </div>;
}
