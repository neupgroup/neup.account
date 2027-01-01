/**
 * ::neup.documentation::inapp-auth-callbacks
 * ::title In-App Auth Callbacks
 *
 * URL helpers for carrying auth callback context and flow parameters through browser navigation.
 *
 * ::public
 *
 * This module parses application callback context and appends it to in-app auth routes when needed.
 *
 * ::public end
 *
 * ::private
 *
 * The helpers are specific to the account app's external-auth handshake and multi-step auth pages, so they must not live in `core`.
 *
 * ::private end
 *
 * ::end
 */

type SearchParamsLike = {
  get: (key: string) => string | null;
};

export type AuthCallbackContext = {
  appId: string | null;
  authenticatesTo: string | null;
  state: string | null;
};

const ANDROID_CONTEXT_PREFIX = 'android:androidcontenxtlink';
const IOS_CONTEXT_PREFIX = 'ios:ioscontextlink';

/** Resolves the callback target from the platform-tagged application context. */
export function getAuthenticatesToTarget(value: string): string {
  const prefix = value.startsWith(ANDROID_CONTEXT_PREFIX)
    ? ANDROID_CONTEXT_PREFIX
    : value.startsWith(IOS_CONTEXT_PREFIX)
      ? IOS_CONTEXT_PREFIX
      : null;
  if (!prefix) return value;
  const encodedTarget = value.slice(prefix.length);
  try {
    return decodeURIComponent(encodedTarget);
  } catch {
    return encodedTarget;
  }
}

/** Encodes native callback targets while leaving web callback URLs as normal URL values. */
function normalizeAuthenticatesTo(value: string | null): string | null {
  if (!value) return null;
  const prefix = value.startsWith(ANDROID_CONTEXT_PREFIX)
    ? ANDROID_CONTEXT_PREFIX
    : value.startsWith(IOS_CONTEXT_PREFIX)
      ? IOS_CONTEXT_PREFIX
      : null;
  if (!prefix) return value;
  return `${prefix}${encodeURIComponent(getAuthenticatesToTarget(value))}`;
}

export function getAuthCallbackContext(searchParams: SearchParamsLike): AuthCallbackContext {
  const appId = searchParams.get('application');
  const authenticatesTo = normalizeAuthenticatesTo(searchParams.get('authenticatesTo') || searchParams.get('authenticatesto'));
  const state = searchParams.get('state');

  return {
    appId,
    authenticatesTo,
    state,
  };
}

export function hasAuthCallbackContext(searchParams: SearchParamsLike): boolean {
  const { appId, authenticatesTo } = getAuthCallbackContext(searchParams);
  return Boolean(appId && authenticatesTo);
}

export function shouldReturnToAuthStart(searchParams: SearchParamsLike): boolean {
  const { appId, authenticatesTo } = getAuthCallbackContext(searchParams);
  return Boolean(appId && authenticatesTo);
}

export function appendAuthCallbackContext(path: string, searchParams: SearchParamsLike): string {
  const { appId, authenticatesTo, state } = getAuthCallbackContext(searchParams);

  if (!appId || !authenticatesTo) {
    return path;
  }

  const params = new URLSearchParams();
  params.set('application', appId);
  params.set('authenticatesTo', authenticatesTo);
  if (state) params.set('state', state);

  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}${params.toString()}`;
}

export function appendRedirect(path: string, redirects: string | null): string {
  if (!redirects) {
    return path;
  }

  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}redirects=${encodeURIComponent(redirects)}`;
}

export function getAppDisplayName(appName: string | null | undefined): string {
  if (!appName) {
    return 'this app';
  }

  return appName;
}

export function buildCallbackUrl(
  authenticatesTo: string,
  context: Pick<AuthCallbackContext, 'appId' | 'authenticatesTo' | 'state'>,
  status?: 'allowed' | 'denied' | 'cancelled'
): string {
  const callbackTarget = getAuthenticatesToTarget(authenticatesTo);
  const target = new URL(callbackTarget, 'http://localhost');

  if (context.appId) {
    target.searchParams.set('application', context.appId);
  }

  if (context.authenticatesTo) {
    target.searchParams.set('authenticatesTo', context.authenticatesTo);
  }

  if (context.state) target.searchParams.set('state', context.state);

  if (status) {
    target.searchParams.set('authStatus', status);
  }

  if (/^https?:\/\//i.test(callbackTarget)) {
    return target.toString();
  }

  return `${target.pathname}${target.search}${target.hash}`;
}

type SearchParamsRecord = Record<string, string | string[] | undefined>;

type ServerAuthContext = {
  appId: string | null;
  authenticatesTo: string | null;
  state: string | null;
};

function pickFirst(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0] ?? undefined;
  return value;
}

export function getServerAuthContext(searchParams: SearchParamsRecord): ServerAuthContext {
  const appId = pickFirst(searchParams.application) || null;
  const authenticatesTo = normalizeAuthenticatesTo(pickFirst(searchParams.authenticatesTo) || pickFirst(searchParams.authenticatesto) || null);
  const state = pickFirst(searchParams.state) || null;
  return { appId, authenticatesTo, state };
}

export function buildAuthQuery(context: ServerAuthContext): string {
  const params = new URLSearchParams();
  if (context.appId) params.set('application', context.appId);
  if (context.authenticatesTo) params.set('authenticatesTo', context.authenticatesTo);
  if (context.state) params.set('state', context.state);
  return params.toString();
}

export function buildAuthPath(pathname: string, context: ServerAuthContext): string {
  const query = buildAuthQuery(context);
  return query ? `${pathname}?${query}` : pathname;
}

export function buildAuthCallbackWithStatus(context: ServerAuthContext, status: 'allowed' | 'denied' | 'cancelled'): string {
  if (!context.authenticatesTo) return '/auth/start';
  return buildCallbackUrl(context.authenticatesTo, context, status);
}

export type FlowParams = {
  backsTo: string | null;
  steps: string | null;
};

export function getFlowParams(searchParams: SearchParamsLike): FlowParams {
  return {
    backsTo: searchParams.get('backsTo'),
    steps: searchParams.get('steps'),
  };
}

export function getServerFlowParams(searchParams: SearchParamsRecord): FlowParams {
  return {
    backsTo: pickFirst(searchParams.backsTo) || null,
    steps: pickFirst(searchParams.steps) || null,
  };
}

export function hasFlowParams(searchParams: SearchParamsLike): boolean {
  const { backsTo, steps } = getFlowParams(searchParams);
  return Boolean(backsTo || steps);
}

export function appendFlowParams(path: string, searchParams: SearchParamsLike | null | undefined): string {
  if (!searchParams) return path;

  const { backsTo, steps } = getFlowParams(searchParams);

  if (!backsTo && !steps) {
    return path;
  }

  const separator = path.includes('?') ? '&' : '?';
  const params = new URLSearchParams();

  if (backsTo) params.set('backsTo', backsTo);
  if (steps) params.set('steps', steps);

  return `${path}${separator}${params.toString()}`;
}

export function appendFlowParamsObject(path: string, flowParams: FlowParams): string {
  if (!flowParams.backsTo && !flowParams.steps) {
    return path;
  }

  const [basePath, existingQuery] = path.split('?');
  const existing = new URLSearchParams(existingQuery || '');

  if (flowParams.backsTo && !existing.has('backsTo')) {
    existing.set('backsTo', flowParams.backsTo);
  }
  if (flowParams.steps && !existing.has('steps')) {
    existing.set('steps', flowParams.steps);
  }

  const query = existing.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function appendAuthContextAndFlowParams(
  path: string,
  searchParams: SearchParamsLike
): string {
  let result = appendAuthCallbackContext(path, searchParams);
  result = appendFlowParams(result, searchParams);
  return result;
}
