import { NextResponse, type NextRequest } from 'next/server';
import crypto from 'crypto';
import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';
import { resolveGuestAccount } from '@/services/account/guestAccount';
import { logError } from '@/services/error-logger';

export const dynamic = 'force-dynamic';

/** Handles the browser grant handshake and constructs its redirect URLs. */
export async function GET(request: NextRequest) {
  await resolveGuestAccount(null, {
    method: request.method,
    path: `${request.nextUrl.pathname}${request.nextUrl.search}`,
  });

  const requestUrl = request.url;
  const searchParams = request.nextUrl.searchParams;
  const authenticatesTo = searchParams.get('authenticatesTo');
  const appId = searchParams.get('app');
  const errorRedirect = (error: string, description?: string) => {
    const url = new URL('/auth/start', requestUrl);
    url.searchParams.set('error', error);
    if (description) url.searchParams.set('error_description', description);
    return NextResponse.redirect(url);
  };

  if (!authenticatesTo) return errorRedirect('invalid_request');
  if (searchParams.has('appId')) {
    return errorRedirect('invalid_request', 'Use ?app=... instead of ?appId=...');
  }
  if (!appId) return errorRedirect('missing_app');

  try {
    new URL(authenticatesTo);
  } catch {
    return errorRedirect('invalid_redirect');
  }

  const callbackUrl = new URL(authenticatesTo);
  searchParams.forEach((value, key) => {
    if (key !== 'authenticatesTo' && key !== 'app') callbackUrl.searchParams.set(key, value);
  });

  try {
    const application = await prisma.application.findUnique({ where: { id: appId } });
    if (!application?.appSecret) {
      callbackUrl.searchParams.set('error', 'invalid_app');
      return NextResponse.redirect(callbackUrl);
    }

    const registeredCallback = await prisma.applicationBridge.findFirst({
      where: { appId, type: 'authenticatesTo', value: authenticatesTo },
      select: { id: true },
    });
    if (!registeredCallback) {
      callbackUrl.searchParams.set('error', 'invalid_redirect');
      return NextResponse.redirect(callbackUrl);
    }

    const session = await getActiveSession();
    if (!session) {
      const signPageUrl = new URL('/auth/sign', requestUrl);
      signPageUrl.searchParams.set('authenticatesTo', authenticatesTo);
      signPageUrl.searchParams.set('application', appId);
      const state = searchParams.get('state');
      if (state) signPageUrl.searchParams.set('state', state);
      return NextResponse.redirect(signPageUrl);
    }

    const tempToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 5);
    await prisma.authnRequest.create({
      data: {
        id: tempToken,
        type: 'bridge_grant',
        status: 'pending',
        data: { appId },
        accountId: session.accountId,
        expiresAt,
      },
    });

    const existingConnection = await prisma.connection.findUnique({
      where: { accountId_appId: { accountId: session.accountId, appId } },
      select: { id: true },
    });
    callbackUrl.searchParams.set('tempToken', tempToken);
    callbackUrl.searchParams.set('authType', existingConnection ? 'signin' : 'signup');
    return NextResponse.redirect(callbackUrl);
  } catch (error) {
    await logError('database', error, 'bridge_build_grant_redirect');
    callbackUrl.searchParams.set('error', 'internal_server_error');
    return NextResponse.redirect(callbackUrl);
  }
}
