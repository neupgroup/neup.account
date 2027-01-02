import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('@neup/core/database/prisma', () => ({ default: {
  application: { findUnique: vi.fn() },
  applicationBridge: { findMany: vi.fn() },
} }));
vi.mock('@/services/account/verify', () => ({ getActiveSession: vi.fn() }));
vi.mock('@/services/auth/proof-grant', () => ({
  createProofGrant: vi.fn(),
  isRegisteredProofGrantCallback: vi.fn(),
  parseGrantContext: vi.fn(),
}));
vi.mock('@/services/auth/grant', () => ({ bridgeIssueGrant: vi.fn() }));
import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';
import { createProofGrant, isRegisteredProofGrantCallback, parseGrantContext } from '@/services/auth/proof-grant';
import { bridgeIssueGrant } from '@/services/auth/grant';
import { GET, POST } from '@/app/auth/grant/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(parseGrantContext).mockReturnValue({
    app: 'app', platform: 'android', authorizesTo: 'neupestate://auth/callback', state: 'state', challenge: 'a'.repeat(43),
  });
  vi.mocked(prisma.application.findUnique).mockResolvedValue({ appSecret: 'secret' } as any);
  vi.mocked(isRegisteredProofGrantCallback).mockResolvedValue(true);
  vi.mocked(getActiveSession).mockResolvedValue({ accountId: 'account' } as any);
  vi.mocked(createProofGrant).mockResolvedValue('code');
});
const url = 'https://neupgroup.com/account/auth/grant?app=app&platform=android&authorizesTo=neupestate%3A%2F%2Fauth%2Fcallback&state=state&challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
it('returns native callback Location without caching or referrer disclosure', async () => {
  const response = await GET(new NextRequest(url));
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toContain('neupestate://auth/callback');
  expect(response.headers.get('location')).toContain('tempcode=code');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
});
it('returns a local failure on database errors', async () => {
  vi.mocked(prisma.application.findUnique).mockRejectedValue(new Error('database error'));
  expect((await GET(new NextRequest(url))).status).toBe(500);
});
it.each(['{', 'null', '[]', '{"tempToken":"legacy"}'])('rejects invalid exchange body %s', async body => {
  const response = await POST(new NextRequest(url, { method: 'POST', body }));
  expect(response.status).toBe(400);
  expect(bridgeIssueGrant).not.toHaveBeenCalled();
});
it('passes the full proof exchange to the service and disables caching', async () => {
  const body = { app: 'app', platform: 'android', authorizesTo: 'neupestate://auth/callback', state: 'state', challenge: 'challenge', proof: 'proof', tempcode: 'code' };
  vi.mocked(bridgeIssueGrant).mockResolvedValue({ status: 200, body: { success: true, token: 'token' } });
  const response = await POST(new NextRequest(url, { method: 'POST', body: JSON.stringify(body) }));
  expect(bridgeIssueGrant).toHaveBeenCalledWith(body);
  expect(await response.json()).toEqual({ success: true, token: 'token' });
  expect(response.headers.get('cache-control')).toBe('no-store');
});
