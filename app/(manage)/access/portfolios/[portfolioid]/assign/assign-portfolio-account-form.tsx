'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { assignPortfolioAccountAsset } from '@/services/manage/portfolios/asset-actions';

type MemberOption = { accountId: string; name: string; role: 'owner' | 'manager' | 'member' };

/** Lets an authorized portfolio manager grant an account asset to a member. */
export function AssignPortfolioAccountForm({
  portfolioId,
  assetAccountId,
  members,
  allowedRoles,
  initialMemberAccountId,
}: {
  portfolioId: string;
  assetAccountId: string;
  members: MemberOption[];
  allowedRoles: Array<'owner' | 'manager' | 'member'>;
  initialMemberAccountId?: string;
}) {
  const router = useRouter();
  const [memberAccountId, setMemberAccountId] = useState(initialMemberAccountId ?? '');
  const [role, setRole] = useState<'owner' | 'manager' | 'member'>(allowedRoles[0] ?? 'member');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleAssign() {
    if (!memberAccountId) return;
    setError(null);
    startTransition(async () => {
      const result = await assignPortfolioAccountAsset({ portfolioId, assetAccountId, memberAccountId, role });
      if (result.success) {
        router.push(`/access/portfolios/${encodeURIComponent(portfolioId)}/accounts/${encodeURIComponent(assetAccountId)}`);
        router.refresh();
      } else {
        setError(result.error ?? 'Could not assign this account.');
      }
    });
  }

  return (
    <div className="grid max-w-xl gap-4 rounded-xl border p-4">
      <label className="grid gap-2 text-sm font-medium">
        Portfolio member
        <select className="h-10 rounded-md border bg-background px-3" value={memberAccountId} onChange={(event) => setMemberAccountId(event.target.value)} disabled={Boolean(initialMemberAccountId)}>
          <option value="">Choose a member</option>
          {members.map((member) => <option key={member.accountId} value={member.accountId}>{member.name} · {member.role}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Role
        <select className="h-10 rounded-md border bg-background px-3" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
          {allowedRoles.map((allowedRole) => <option key={allowedRole} value={allowedRole}>{allowedRole}</option>)}
        </select>
      </label>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div><Button htmlType="button" type="solid" variant="primary" disabled={!memberAccountId || pending} onClick={handleAssign}>{pending ? 'Assigning…' : 'Assign account'}</Button></div>
    </div>
  );
}

/** Shows the assignment form layout while portfolio data loads. */
export function AssignPortfolioAccountFormSkeleton() {
  return <div className="grid max-w-xl gap-4 rounded-xl border p-4" aria-busy="true"><div className="h-10 rounded-md bg-muted" /><div className="h-10 rounded-md bg-muted" /><div className="h-9 w-32 rounded-md bg-muted" /></div>;
}
