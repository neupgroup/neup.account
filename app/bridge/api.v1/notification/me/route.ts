import { NextRequest, NextResponse } from 'next/server';
import { getMyNotifications, markMyNotificationRead } from '@/services/notifications';
import { getRequestSession } from '@/services/auth/request-auth';

export const dynamic = 'force-dynamic';

async function accountId(request: NextRequest) {
  const session = await getRequestSession(request);
  return session?.accountId ?? null;
}

export async function GET(request: NextRequest) {
  const id = await accountId(request);
  if (!id) return NextResponse.json({ success: false, error: 'notification.auth.invalid' }, { status: 401 });

  const notifications = await getMyNotifications(id);
  return NextResponse.json({ success: true, notifications });
}

export async function PATCH(request: NextRequest) {
  const id = await accountId(request);
  if (!id) return NextResponse.json({ success: false, error: 'notification.auth.invalid' }, { status: 401 });

  let body: { notificationId?: string; id?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'notification.request.invalid' }, { status: 400 }); }
  const notificationId = body.notificationId ?? body.id;
  if (!notificationId) return NextResponse.json({ success: false, error: 'notification.id.empty' }, { status: 400 });

  const result = await markMyNotificationRead(id, notificationId);
  if (!result.count) return NextResponse.json({ success: false, error: 'notification.not_found' }, { status: 404 });
  return NextResponse.json({ success: true, notificationId, read: true });
}
