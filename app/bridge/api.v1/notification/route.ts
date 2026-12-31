import { NextResponse, type NextRequest } from 'next/server';
import { constants, privateDecrypt } from 'crypto';
import {
  countNotificationRows,
  createNotificationRow,
  deleteNotificationRow,
  listNotificationRows,
  markNotificationRowRead,
  resolveNotificationTarget,
} from '@/services/notifications/operations';
import { writeApplicationDevLog } from '@/services/applications/dev-logs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type BodyObject = Record<string, unknown>;

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': [
      'Content-Type',
      'X-Application-Id',
      'X-Application',
      'X-App-Id',
      'X-App-Secret',
      'X-Appsecret',
      'Neup-App-Secret',
      'Neup-App-Id',
      'Application',
      'ApplicationId',
      'Application-Id',
      'AppId',
      'AppSecret',
      'App-Secret',
    ].join(', '),
    'Vary': 'Origin',
  };
}

function resolveOrigin(request: NextRequest): string | null {
  const origin = request.headers.get('origin');
  if (origin) return origin;

  const referer = request.headers.get('referer');
  if (!referer) return null;

  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function OPTIONS(request: NextRequest) {
  const origin = resolveOrigin(request);
  return new NextResponse(null, {
    status: 204,
    headers: origin ? corsHeaders(origin) : undefined,
  });
}

function base64urlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.length % 4 === 0
    ? normalized
    : normalized + '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(padded, 'base64').toString('utf8');
}

function normalizePem(pem: string): string {
  const normalized = pem.trim().replace(/\\n/g, '\n');
  return normalized.includes('-----/n') || normalized.includes('/n-----')
    ? normalized.replace(/\/n/g, '\n')
    : normalized;
}

function decryptPublicKeyPayload(input: string): BodyObject {
  const privateKey = process.env.AUTH_PRIVATE_KEY;
  if (!privateKey) return {};

  try {
    const encrypted = Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const decrypted = privateDecrypt(
      {
        key: normalizePem(privateKey),
        padding: constants.RSA_PKCS1_OAEP_PADDING,
      },
      encrypted,
    ).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as BodyObject
      : {};
  } catch {
    return {};
  }
}

function parseEncodedPayload(input: unknown): BodyObject {
  if (!input || typeof input !== 'string') return {};

  const encryptedPayload = decryptPublicKeyPayload(input);
  if (Object.keys(encryptedPayload).length > 0) return encryptedPayload;

  try {
    const parsed = JSON.parse(base64urlDecode(input));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as BodyObject
      : {};
  } catch {
    return {};
  }
}

function normalizeKey(input: string): string {
  return input.replace(/[_-]/g, '').toLowerCase();
}

function readValue(input: BodyObject, canonical: string): string | null {
  const target = normalizeKey(canonical);
  for (const [key, value] of Object.entries(input)) {
    if (normalizeKey(key) !== target || typeof value !== 'string') continue;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

function readNumberValue(input: BodyObject, canonical: string): string | number | null {
  const target = normalizeKey(canonical);
  for (const [key, value] of Object.entries(input)) {
    if (normalizeKey(key) !== target) continue;
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

function readBooleanValue(input: BodyObject, canonical: string): boolean | null {
  const target = normalizeKey(canonical);
  for (const [key, value] of Object.entries(input)) {
    if (normalizeKey(key) !== target) continue;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      if (value.toLowerCase() === 'true') return true;
      if (value.toLowerCase() === 'false') return false;
    }
  }
  return null;
}

async function readJsonBody(request: NextRequest): Promise<BodyObject> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) return {};

  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body)
      ? body as BodyObject
      : {};
  } catch {
    return {};
  }
}

function readQueryInput(request: NextRequest): BodyObject {
  const query = Object.fromEntries(request.nextUrl.searchParams.entries());
  return {
    ...query,
  };
}

function buildServiceInput(input: BodyObject) {
  return {
    appSecret: readValue(input, 'appSecret'),
    applicationId: readValue(input, 'applicationId') ?? readValue(input, 'appId'),
    mode: readValue(input, 'mode'),
    accountId: readValue(input, 'accountId'),
    connectionId: readValue(input, 'connectionId'),
    notificationId: readValue(input, 'notificationId') ?? readValue(input, 'id'),
    limit: readNumberValue(input, 'limit'),
    offset: readNumberValue(input, 'offset') ?? readNumberValue(input, 'offsset'),
    action: readValue(input, 'action'),
    title: readValue(input, 'title'),
    message: readValue(input, 'message'),
    type: readValue(input, 'type'),
    persistence: readBooleanValue(input, 'persistence'),
    deletableOn: readValue(input, 'deletableOn'),
    read: readBooleanValue(input, 'read'),
    patchAction: readValue(input, 'action') as 'read' | 'dismiss' | null,
    detail: Object.prototype.hasOwnProperty.call(input, 'detail') ? input.detail : undefined,
  };
}

function readCredentialHeaders(request: NextRequest): BodyObject {
  return {
    applicationId:
      request.headers.get('x-application-id') ??
      request.headers.get('x-application') ??
      request.headers.get('x-app-id') ??
      request.headers.get('neup-app-id') ??
      request.headers.get('applicationId') ??
      request.headers.get('application-id') ??
      request.headers.get('appId') ??
      request.headers.get('application'),
    appSecret:
      request.headers.get('x-app-secret') ??
      request.headers.get('x-appsecret') ??
      request.headers.get('neup-app-secret') ??
      request.headers.get('appSecret') ??
      request.headers.get('app-secret') ??
      request.headers.get('appsecret'),
  };
}

type RouteResult = { status: number; body: Record<string, unknown> };

/** Formats database notification rows for this endpoint's wire contract. */
function serializeNotification(row: {
  id: string;
  accountId: string;
  applicationId: string | null;
  action: string | null;
  title: string | null;
  message: string | null;
  type: string;
  read: boolean;
  createdAt: Date;
  deletableOn: Date | null;
  persistence: string | null;
  detail: unknown;
}) {
  return {
    id: row.id,
    accountId: row.accountId,
    applicationId: row.applicationId,
    action: row.action,
    title: row.title,
    message: row.message,
    type: row.type,
    read: row.read,
    createdAt: row.createdAt.toISOString(),
    deletableOn: row.deletableOn?.toISOString() ?? null,
    persistence: row.persistence,
    detail: row.detail,
  };
}

/** Maps domain target failures to the endpoint's HTTP response contract. */
function targetFailure(reason: string): RouteResult {
  switch (reason) {
    case 'target_conflict': return { status: 400, body: { success: false, error: 'exactly_one_target_required' } };
    case 'credentials_required': return { status: 400, body: { success: false, error: 'invalid_request', error_description: 'applicationId and appSecret headers are required.' } };
    case 'connection_missing': return { status: 404, body: { success: false, error: 'connection_not_found' } };
    case 'application_inactive': return { status: 403, body: { success: false, error: 'application_not_active' } };
    case 'target_mismatch': return { status: 409, body: { success: false, error: 'account_connection_mismatch', error_description: 'accountId does not match the supplied connectionId.' } };
    default: return { status: 401, body: { success: false, error: 'invalid_app_credentials' } };
  }
}

/** Resolves the normalized route credentials and target through the shared domain service. */
type ResolvedNotificationRouteTarget =
  | { target: { applicationId: string; accountId: string | null; party: number } }
  | { failure: RouteResult };

async function resolveRouteTarget(input: ReturnType<typeof buildServiceInput>): Promise<ResolvedNotificationRouteTarget> {
  const target = await resolveNotificationTarget({
    applicationId: input.applicationId,
    appSecret: input.appSecret,
    accountId: input.accountId,
    connectionId: input.connectionId,
  });
  return target.ok ? { target } : { failure: targetFailure(target.reason) };
}

/** Handles a normalized list request and shapes its endpoint response. */
async function getNotificationList(input: ReturnType<typeof buildServiceInput>): Promise<RouteResult> {
  try {
    const resolved = await resolveRouteTarget(input);
    if ('failure' in resolved) return resolved.failure;
    const { target } = resolved;
    const wildcard = input.mode === 'wildcard';
    if (wildcard && target.party !== 0) {
      return { status: 403, body: { success: false, error: 'wildcard_requires_internal_application', error_description: 'Wildcard notification access is limited to applications with party 0 (internal).' } };
    }
    const limitValue = typeof input.limit === 'number' ? input.limit : Number.parseInt(String(input.limit ?? ''), 10);
    const offsetValue = typeof input.offset === 'number' ? input.offset : Number.parseInt(String(input.offset ?? ''), 10);
    const limit = Number.isFinite(limitValue) && limitValue > 0 ? Math.min(Math.max(Math.floor(limitValue), 10), 100) : 15;
    const offset = Number.isFinite(offsetValue) && offsetValue >= 0 ? Math.floor(offsetValue) : 0;
    const scope = { applicationId: target.applicationId, accountId: target.accountId, wildcard };
    const [total, rows] = await Promise.all([
      countNotificationRows(scope),
      listNotificationRows({ ...scope, offset, limit }),
    ]);
    return { status: 200, body: { success: true, data: rows.map(serializeNotification), meta: { total, returned: rows.length, offset, limit, maxLimit: 100, applicationId: target.applicationId, accountId: target.accountId, mode: wildcard ? 'wildcard' : 'scoped' } } };
  } catch (error) {
    console.error('notification list failed', error);
    return { status: 500, body: { success: false, error: 'notification_fetch_failed' } };
  }
}

/** Handles a normalized create request and shapes its endpoint response. */
async function createNotification(input: ReturnType<typeof buildServiceInput>): Promise<RouteResult> {
  try {
    const resolved = await resolveRouteTarget(input);
    if ('failure' in resolved) return resolved.failure;
    const { target } = resolved;
    if (!target.accountId) return { status: 400, body: { success: false, error: 'invalid_request', error_description: 'accountId or connectionId is required to create a notification.' } };
    const action = input.action?.trim() ?? '';
    if (!action || /\s/.test(action)) return { status: 400, body: { success: false, error: 'invalid_action', error_description: 'action must be a non-empty string without spaces.' } };
    const title = input.title?.trim() ?? '';
    if (!title) return { status: 400, body: { success: false, error: 'invalid_title' } };
    const type = input.type?.trim() ?? '';
    if (!['warning', 'error', 'informative', 'success'].includes(type)) return { status: 400, body: { success: false, error: 'invalid_type' } };
    if (typeof input.persistence !== 'boolean') return { status: 400, body: { success: false, error: 'invalid_persistence' } };
    const deletableOn = input.deletableOn ? new Date(input.deletableOn) : null;
    if (deletableOn && Number.isNaN(deletableOn.getTime())) return { status: 400, body: { success: false, error: 'invalid_deletableOn' } };
    const row = await createNotificationRow({
      accountId: target.accountId,
      applicationId: target.applicationId,
      action,
      title,
      message: input.message?.trim() || null,
      type,
      persistence: input.persistence ? 'permanent' : null,
      deletableOn,
      detail: input.detail === undefined ? undefined : input.detail as import('@/prisma/client').Prisma.InputJsonValue,
      read: input.read ?? false,
    });
    return { status: 201, body: { success: true, notification: serializeNotification(row) } };
  } catch (error) {
    console.error('notification create failed', error);
    return { status: 500, body: { success: false, error: 'notification_create_failed' } };
  }
}

/** Handles a normalized read or dismiss request and shapes its endpoint response. */
async function updateNotification(input: ReturnType<typeof buildServiceInput>): Promise<RouteResult> {
  try {
    const resolved = await resolveRouteTarget(input);
    if ('failure' in resolved) return resolved.failure;
    const { target } = resolved;
    if (!target.accountId) return { status: 400, body: { success: false, error: 'invalid_request', error_description: 'accountId or connectionId is required.' } };
    const notificationId = input.notificationId?.trim();
    if (!notificationId) return { status: 400, body: { success: false, error: 'notificationId is required.' } };
    if (input.patchAction !== 'read' && input.patchAction !== 'dismiss') return { status: 400, body: { success: false, error: 'invalid_action', error_description: 'action must be read or dismiss.' } };
    const result = input.patchAction === 'dismiss'
      ? await deleteNotificationRow({ id: notificationId, accountId: target.accountId, applicationId: target.applicationId })
      : await markNotificationRowRead({ id: notificationId, accountId: target.accountId, applicationId: target.applicationId });
    return result.count > 0
      ? { status: 200, body: { success: true } }
      : { status: 404, body: { success: false, error: 'notification_not_found' } };
  } catch (error) {
    console.error('notification update failed', error);
    return { status: 500, body: { success: false, error: 'notification_update_failed' } };
  }
}

async function respond(
  request: NextRequest,
  method: string,
  rawInput: BodyObject,
  result: { status: number; body: Record<string, unknown> },
) {
  const appIdForLog =
    typeof result.body?.meta === 'object' && result.body.meta && 'applicationId' in result.body.meta
      ? String((result.body.meta as Record<string, unknown>).applicationId ?? '')
      : typeof result.body?.notification === 'object' && result.body.notification && 'applicationId' in result.body.notification
        ? String((result.body.notification as Record<string, unknown>).applicationId ?? '')
        : null;

  await writeApplicationDevLog({
    appId: appIdForLog,
    endpoint: '/bridge/api.v1/notification',
    method,
    requestHeaders: {
      'content-type': request.headers.get('content-type'),
      'x-forwarded-for': request.headers.get('x-forwarded-for'),
      'cf-connecting-ip': request.headers.get('cf-connecting-ip'),
      'x-real-ip': request.headers.get('x-real-ip'),
      origin: request.headers.get('origin'),
      referer: request.headers.get('referer'),
      'user-agent': request.headers.get('user-agent'),
    },
    requestPath: request.nextUrl.pathname,
    requestQuery: Object.fromEntries(request.nextUrl.searchParams.entries()),
    statusCode: result.status,
    requestBody: method === 'GET' ? undefined : rawInput,
    responseBody: result.body,
    error: typeof result.body.error === 'string' ? result.body.error : undefined,
  });

  const origin = resolveOrigin(request);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: origin ? corsHeaders(origin) : undefined,
  });
}

async function readMutationInput(request: NextRequest): Promise<BodyObject> {
  const body = await readJsonBody(request);
  return {
    ...parseEncodedPayload(body.payload),
    ...body,
  };
}

/**
 * ::neup.documentation::bridge-notification-endpoint
 * ::api /bridge/api.v1/notification
 *
 * Application-scoped notification API.
 *
 * ::public
 *
 * `GET` lists notifications, `POST` creates one notification, and `PATCH` reads or dismisses a notification.
 * `GET ?mode=wildcard` removes the application scope and may filter by
 * `accountId`; it is only available when the supplied application has party 0
 * (internal).
 *
 * ::public end
 *
 * ::private
 *
 * The route converts the bridge contract into normalized inputs and formats HTTP responses. Notification persistence is shared with the signed-in application through `services/notifications/operations.ts`.
 *
 * ::private end
 *
 * ::end
 */
export async function GET(request: NextRequest) {
  const input = { ...readQueryInput(request), ...readCredentialHeaders(request) };
  const result = await getNotificationList(buildServiceInput(input));
  return respond(request, 'GET', input, result);
}

export async function POST(request: NextRequest) {
  const input = { ...(await readMutationInput(request)), ...readCredentialHeaders(request) };
  const result = await createNotification(buildServiceInput(input));
  return respond(request, 'POST', input, result);
}

export async function PATCH(request: NextRequest) {
  const input = { ...(await readMutationInput(request)), ...readCredentialHeaders(request) };
  const result = await updateNotification(buildServiceInput(input));
  return respond(request, 'PATCH', input, result);
}
