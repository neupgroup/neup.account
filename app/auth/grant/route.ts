import { NextRequest, NextResponse } from 'next/server';
import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';
import {
  createProofGrant,
  isRegisteredProofGrantCallback,
  parseGrantContext,
} from '@/services/auth/proof-grant';
import { bridgeIssueGrant } from '@/services/auth/grant';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', Pragma: 'no-cache', 'Referrer-Policy': 'no-referrer' };
const contextKeys = ['app', 'platform', 'authorizesTo', 'state', 'challenge'] as const;

/** Parses the browser request and builds the proof grant redirect. */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const fail = (error: string) => {
      const url = new URL('/account/auth/start', request.url);
      url.searchParams.set('error', error);
      return new NextResponse(null, { status: 303, headers: { ...headers, Location: url.toString() } });
    };
    if (contextKeys.some((key) => params.getAll(key).length !== 1) || ['appId', 'authenticatesTo', 'proof', 'tempcode'].some((key) => params.has(key))) {
      return fail('invalid_request');
    }

    const context = parseGrantContext(Object.fromEntries(params));
    if (!context) return fail('invalid_request');
    let callback: URL;
    try {
      callback = new URL(context.authorizesTo);
      if (callback.username || callback.password || callback.hash) return fail('invalid_request');
      if (context.platform === 'web' && callback.protocol !== 'https:') return fail('invalid_request');
      if (['http:', 'javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:', 'ftp:'].includes(callback.protocol)) return fail('invalid_request');
      if (['app', 'platform', 'authorizesTo', 'state', 'tempcode', 'proof', 'challenge'].some((key) => callback.searchParams.has(key))) return fail('invalid_request');
    } catch {
      return fail('invalid_request');
    }

    const application = await prisma.application.findUnique({ where: { id: context.app }, select: { appSecret: true } });
    if (!application?.appSecret) return fail('invalid_app');
    if (!await isRegisteredProofGrantCallback(context)) return fail('invalid_redirect');

    const session = await getActiveSession({ expectedGuest: false });
    if (!session) {
      const signInUrl = new URL('/account/auth/signin', request.url);
      signInUrl.searchParams.set('backsTo', `/auth/grant?${new URLSearchParams(context)}`);
      return new NextResponse(null, { status: 303, headers: { ...headers, Location: signInUrl.toString() } });
    }

    const tempcode = await createProofGrant(context, session.accountId);
    for (const key of ['app', 'platform', 'authorizesTo', 'state'] as const) callback.searchParams.set(key, context[key]);
    callback.searchParams.set('tempcode', tempcode);
    return new NextResponse(null, { status: 303, headers: { ...headers, Location: callback.toString() } });
  } catch {
    return NextResponse.json({ success: false, error: 'internal_server_error' }, { status: 500, headers });
  }
}

/** Exchanges the submitted grant proof through the grant domain service. */
export async function POST(request: NextRequest) {
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: 'invalid_request' }, { status: 400, headers });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !body.tempcode || body.tempToken) {
    return NextResponse.json({ success: false, error: 'invalid_request' }, { status: 400, headers });
  }
  const result = await bridgeIssueGrant(body);
  return NextResponse.json(result.body, { status: result.status, headers });
}
