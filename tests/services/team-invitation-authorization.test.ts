import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  accountFindUnique: vi.fn(),
  memberFindFirst: vi.fn(),
  memberDeleteMany: vi.fn(),
  accessDeleteMany: vi.fn(),
  requestFindFirst: vi.fn(),
  requestCreate: vi.fn(),
  notificationCreate: vi.fn(),
  getPersonalAccountId: vi.fn(),
  logActivity: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('@neup/core/database/prisma', () => ({
  default: {
    account: { findUnique: mocks.accountFindUnique },
    member: { findFirst: mocks.memberFindFirst },
    request: { findFirst: mocks.requestFindFirst },
    $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      request: { create: mocks.requestCreate },
      notification: { create: mocks.notificationCreate },
      member: { deleteMany: mocks.memberDeleteMany },
      access: { deleteMany: mocks.accessDeleteMany },
    })),
  },
  Prisma: {},
}));
vi.mock('@neup/logica/permission', () => ({ permission: vi.fn((name: string) => name) }));
vi.mock('@/services/account/verify', () => ({ getPersonalAccountId: mocks.getPersonalAccountId, getActiveAccountId: vi.fn() }));
vi.mock('@/services/log-actions', () => ({ logActivity: mocks.logActivity }));
vi.mock('@/services/error-logger', () => ({ logError: vi.fn() }));
vi.mock('@/services/user', () => ({ checkPermissions: vi.fn(), getUserProfile: vi.fn() }));
vi.mock('@/services/account/access-profile-context', () => ({ resolveAccessProfileContext: vi.fn() }));
vi.mock('@/services/manage/people/access-policy', () => ({ isActiveFamilyAccount: vi.fn(), isSelfIndividualAccount: vi.fn() }));
vi.mock('@/services/applications/authz-scope-policy', () => ({ roleMatchesAccountTypeScopePolicy: vi.fn(), roleMatchesAssignmentModesPolicy: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { inviteDirectMember, removeDirectMember } from '@/services/manage/access/ui-actions';

describe('team invitation authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPersonalAccountId.mockResolvedValue('actor-individual');
    mocks.requestCreate.mockResolvedValue({ id: 'request-1' });
    mocks.notificationCreate.mockResolvedValue({ id: 'notification-1' });
    mocks.requestFindFirst.mockResolvedValue(null);
    mocks.memberFindFirst.mockResolvedValue(null);
    mocks.memberDeleteMany.mockResolvedValue({ count: 1 });
    mocks.accessDeleteMany.mockResolvedValue({ count: 0 });
    mocks.logActivity.mockResolvedValue(undefined);
  });

  it('authorizes an individual target only when it matches the authenticated account', async () => {
    mocks.accountFindUnique
      .mockResolvedValueOnce({ accountType: 'individual' })
      .mockResolvedValueOnce({ accountType: 'individual' });

    const result = await inviteDirectMember('invitee-individual', 'actor-individual');

    expect(result.success).toBe(true);
    expect(mocks.memberFindFirst).toHaveBeenCalledTimes(1); // Duplicate-invitation validation only.
    expect(mocks.logActivity).toHaveBeenCalledWith('invitee-individual', 'access.team.add', 'Success', undefined, 'actor-individual', undefined, [{ targetAccountId: 'actor-individual' }]);
  });

  it.each(['owner', 'manager'])('authorizes a brand invitation for an active %s', async (role) => {
    mocks.accountFindUnique
      .mockResolvedValueOnce({ accountType: 'brand' })
      .mockResolvedValueOnce({ accountType: 'individual' });
    mocks.memberFindFirst
      .mockResolvedValueOnce({ role })
      .mockResolvedValueOnce(null);

    const result = await inviteDirectMember('invitee-individual', 'brand-account');

    expect(result.success).toBe(true);
    expect(mocks.memberFindFirst).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: expect.objectContaining({ parentAccountId: 'brand-account', accountId: 'actor-individual', status: 'active' }) }));
    expect(mocks.requestCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ data: expect.objectContaining({ invitationMemberRole: 'assistant' }) }) }));
  });

  it.each(['guardian', 'manager'])('authorizes dependent invitation for an active %s', async (role) => {
    mocks.accountFindUnique
      .mockResolvedValueOnce({ accountType: 'dependent' })
      .mockResolvedValueOnce({ accountType: 'individual' });
    mocks.memberFindFirst
      .mockResolvedValueOnce({ role })
      .mockResolvedValueOnce(null);

    const result = await inviteDirectMember('invitee-individual', 'dependent-account');

    expect(result.success).toBe(true);
    expect(mocks.requestCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ data: expect.objectContaining({ invitationMemberRole: 'assistant' }) }) }));
  });

  it('does not allow an assistant to invite another member', async () => {
    mocks.accountFindUnique.mockResolvedValueOnce({ accountType: 'brand' });
    mocks.memberFindFirst.mockResolvedValueOnce({ role: 'assistant' });
    const result = await inviteDirectMember('invitee-individual', 'brand-account');
    expect(result).toEqual({ success: false, error: 'Permission denied.' });
    expect(mocks.requestCreate).not.toHaveBeenCalled();
  });

  it('prevents a manager from removing the brand owner', async () => {
    mocks.accountFindUnique.mockResolvedValueOnce({ accountType: 'brand' });
    mocks.memberFindFirst
      .mockResolvedValueOnce({ role: 'manager' })
      .mockResolvedValueOnce({ role: 'owner' });

    const result = await removeDirectMember('brand-owner', 'brand-account');

    expect(result).toEqual({ success: false, error: 'This account role cannot be removed.' });
    expect(mocks.memberDeleteMany).not.toHaveBeenCalled();
  });

  it('allows a manager to remove another manager with a guarded role condition', async () => {
    mocks.accountFindUnique.mockResolvedValueOnce({ accountType: 'brand' });
    mocks.memberFindFirst
      .mockResolvedValueOnce({ role: 'manager' })
      .mockResolvedValueOnce({ role: 'manager' });

    const result = await removeDirectMember('other-manager', 'brand-account');

    expect(result.success).toBe(true);
    expect(mocks.memberDeleteMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ role: { notIn: ['self', 'owner', 'guardian', 'dependent'] } }),
    }));
  });
});
