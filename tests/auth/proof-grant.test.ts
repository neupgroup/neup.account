import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'crypto';
vi.mock('@neup/core/database/prisma', () => ({ default: {
  applicationBridge: { findMany: vi.fn() },
  authnRequest: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
} }));
import prisma from '@neup/core/database/prisma';
import { createProofGrant, consumeProofGrant, isRegisteredProofGrantCallback, parseGrantContext } from '@/services/auth/proof-grant';

const proof = 'a'.repeat(64);
const context = { app: 'app1', platform: 'android', authorizesTo: 'neupestate://auth/callback', state: 'random-state', challenge: crypto.createHash('sha256').update(proof).digest('base64url') };
const tempcode = crypto.randomBytes(32).toString('base64url');
const request = { id: crypto.createHash('sha256').update(tempcode).digest('hex'), type: 'proof_grant', status: 'pending', data: context, accountId: 'account1', expiresAt: new Date(Date.now() + 300000) };
const input = { ...context, proof, tempcode };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.applicationBridge.findMany).mockResolvedValue([{ type: 'authorizesTo', details: { platform: 'android' } }] as any);
  vi.mocked(prisma.authnRequest.findUnique).mockResolvedValue(request as any);
  vi.mocked(prisma.authnRequest.updateMany).mockResolvedValue({ count: 1 });
});

describe('proof grant data', () => {
  it('parses a supported context without doing URL routing work', () => {
    expect(parseGrantContext(context)).toEqual(context);
    expect(parseGrantContext({ ...context, platform: 'linux' })).toBeNull();
  });
  it('creates a hashed one-time code for the account', async () => {
    vi.mocked(prisma.authnRequest.create).mockResolvedValue({} as any);
    const code = await createProofGrant(context, 'account1');
    const data = vi.mocked(prisma.authnRequest.create).mock.calls[0][0].data;
    expect(data.id).toBe(crypto.createHash('sha256').update(code).digest('hex'));
    expect(data.accountId).toBe('account1');
    expect(data.data).toEqual(context);
  });
  it('matches the registered callback platform', async () => {
    expect(await isRegisteredProofGrantCallback(context)).toBe(true);
    vi.mocked(prisma.applicationBridge.findMany).mockResolvedValue([{ type: 'authorizesTo', details: { platform: 'ios' } }] as any);
    expect(await isRegisteredProofGrantCallback(context)).toBe(false);
  });
});

describe('proof exchange', () => {
  it('consumes a valid code with an atomic pending and expiry condition', async () => {
    expect(await consumeProofGrant(input)).toEqual(request);
    expect(prisma.authnRequest.updateMany).toHaveBeenCalledWith({ where: { id: request.id, type: 'proof_grant', status: 'pending', expiresAt: { gt: expect.any(Date) } }, data: { status: 'used' } });
  });
  it.each(['app', 'platform', 'authorizesTo', 'state', 'challenge', 'proof'] as const)('rejects a changed %s without consuming the code', async key => {
    expect(await consumeProofGrant({ ...input, [key]: key === 'proof' ? 'b'.repeat(64) : 'changed' })).toBeNull();
    expect(prisma.authnRequest.updateMany).not.toHaveBeenCalled();
  });
  it('rejects a revoked callback', async () => {
    vi.mocked(prisma.applicationBridge.findMany).mockResolvedValue([]);
    expect(await consumeProofGrant(input)).toBeNull();
  });
});
