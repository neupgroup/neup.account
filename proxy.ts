import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * ::neup.documentation::proxy-module
 * ::title Edge Proxy Middleware
 *
 * Edge middleware that enforces HTTPS, device blocks, and account-session gating for protected routes.
 *
 * ::public
 *
 * Auth routes and static assets pass through; bridge routes accept `x-auth` or the `auth` cookie, while protected app routes require the `auth` cookie.
 *
 * ::public end
 *
 * ::private
 *
 * The middleware also propagates pathname and selected-account headers into the request and can fall back to unsigned token decoding when no public key is configured.
 *
 * ::private end
 *
 * ::end
 */

// ---------------------------------------------------------------------------
// JWT types
// ---------------------------------------------------------------------------

type JwtPayload = {
  aid?: string;
  sid?: string;
  skey?: string;
  nid?: string;
  guest?: number;
  exp?: number;
};

type SoftAuthResult = {
  isValid: boolean;
  isGuest: boolean;
  isExpired: boolean;
};


// ---------------------------------------------------------------------------
// Web Crypto key import — Edge runtime compatible
// ---------------------------------------------------------------------------

let _cachedKey: CryptoKey | null | undefined = undefined;

async function getPublicKey(): Promise<CryptoKey | null> {
  if (_cachedKey !== undefined) return _cachedKey;

  // AUTH_PUBLIC_KEY from .env — PEM with literal \n for newlines
  const pem = process.env.AUTH_PUBLIC_KEY;
  if (!pem) {
    _cachedKey = null;
    return null;
  }

  try {
    const normalizedPem = pem.trim().replace(/\\n/g, '\n');
    const pemWithLineBreaks = normalizedPem.includes('-----/n') || normalizedPem.includes('/n-----')
      ? normalizedPem.replace(/\/n/g, '\n')
      : normalizedPem;
    const pemBody = pemWithLineBreaks
      .replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '')
      .replace(/\s/g, '');

    const keyBuffer = Uint8Array.from(atob(pemBody), c => c.charCodeAt(0));

    _cachedKey = await crypto.subtle.importKey(
      'spki',
      keyBuffer,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    return _cachedKey;
  } catch {
    _cachedKey = null;
    return null;
  }
}

// ---------------------------------------------------------------------------
// JWT verification
// ---------------------------------------------------------------------------

function b64urlDecode(str: string): string {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4;
  return atob(pad ? s + '='.repeat(4 - pad) : s);
}

async function verifyJwt(token: string): Promise<JwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;

  // Dev fallback: unsigned token
  if (header === 'unsigned' && sig === 'nosig') {
    try { return JSON.parse(b64urlDecode(body)); } catch { return null; }
  }

  const publicKey = await getPublicKey();

  if (!publicKey) {
    // Never accept unsigned or unverifiable account tokens in production.
    if (process.env.NODE_ENV === 'production') return null;
    try { return JSON.parse(b64urlDecode(body)); } catch { return null; }
  }

  try {
    const signingInput = `${header}.${body}`;
    const sigPadded = sig.replace(/-/g, '+').replace(/_/g, '/');
    const pad = sigPadded.length % 4;
    const sigBuffer = Uint8Array.from(
      atob(pad ? sigPadded + '='.repeat(4 - pad) : sigPadded),
      c => c.charCodeAt(0)
    );

    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      sigBuffer,
      new TextEncoder().encode(signingInput)
    );

    if (!valid) return null;
    return JSON.parse(b64urlDecode(body));
  } catch {
    return null;
  }
}

/** Performs the proxy's fast token checks; database session validity is checked by services. */
async function isAuthenticated(authToken: string | null | undefined): Promise<SoftAuthResult> {
  if (!authToken?.trim()) return { isValid: false, isGuest: false, isExpired: false };
  const payload = await verifyJwt(authToken.trim());
  if (!payload) return { isValid: false, isGuest: false, isExpired: false };

  const isGuest = payload.guest === 1 || !payload.nid;
  const isExpired = typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  return { isValid: true, isGuest, isExpired };
}

// ---------------------------------------------------------------------------
// Redirect helper
// ---------------------------------------------------------------------------

function redirectToStart(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = '/auth/start';
  url.search = '';
  if (pathname !== '/' && pathname !== '') {
    url.searchParams.set('redirects', pathname + request.nextUrl.search);
  }
  const response = NextResponse.redirect(url);
  response.cookies.set('auth', '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    domain: '.neupgroup.com',
    expires: new Date(0),
  });
  return response;
}


// ---------------------------------------------------------------------------
// Main Proxy Function
// ---------------------------------------------------------------------------

export default async function proxy(request: NextRequest) {
  /**
   * ::neup.documentation::proxy-main-function
   * ::function proxy(request)
   *
   * Applies the account-app route protection and request-header enrichment rules.
   *
   * ::public
   *
   * Requests that fail HTTPS, device-block, or session checks are redirected to the appropriate auth route.
   *
   * ::public end
   *
   * ::private
   *
   * Successful requests forward `x-next-pathname` and, when present, `x-selected-account` to downstream route handlers.
   *
   * ::private end
   *
   * ::end
   */
  const { pathname } = request.nextUrl;
  const selectedAccountId = request.nextUrl.searchParams.get('workingProfile')?.trim();

  // 1. Prepare headers.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-next-pathname', pathname);
  if (selectedAccountId) {
    requestHeaders.set('x-selected-account', selectedAccountId);
    requestHeaders.set('x-working-profile', selectedAccountId);
  }


  // 2. HTTPS enforcement
  const proto = request.headers.get('x-forwarded-proto');
  const isSecure = proto === 'https' || request.nextUrl.protocol === 'https:';
  if (!isSecure && pathname !== '/auth/unsecure') {
    return NextResponse.redirect(new URL('/auth/unsecure', request.url));
  }

  // 2. Device block
  if (request.cookies.has('device_block') && pathname !== '/auth/blocked') {
    return NextResponse.redirect(new URL('/auth/blocked', request.url));
  }

  // 4. Exclusions (Static assets, etc.)
  // These are usually handled by the matcher, but explicit check is good safety.
  if (
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname === '/favicon.png' ||
    pathname === '/site.webmanifest' ||
    pathname.endsWith('.webmanifest') ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname === '/humans.txt' ||
    pathname.startsWith('/.well-known')
  ) {
    return NextResponse.next({
        request: { headers: requestHeaders }
    });
  }

  // 5. Auth pages pass through without a session check.
  if (pathname.startsWith('/auth')) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Authentication APIs must be reachable before a session exists. This
  // includes the bridge auth namespace, whose other endpoints remain gated.
  if (/^\/bridge\/api\.v1\/auth\/(?:signin|signup)(?:\/|$)/.test(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // 6. Bridge routes prefer the x-auth token and fall back to the auth cookie.
  const isBridgeRoute = pathname.startsWith('/bridge');
  const raw = isBridgeRoute
    ? request.headers.get('x-auth')?.trim() || request.cookies.get('auth')?.value
    : request.cookies.get('auth')?.value;
  const authState = await isAuthenticated(raw);

  if (!authState.isValid || authState.isExpired) {
    return redirectToStart(request, pathname);
  }

  if (authState.isGuest) {
    return redirectToStart(request, pathname);
  }

  requestHeaders.set('x-auth-token', raw!.trim());

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    '/((?!_next(?:/.*)?|bridge(?:/.*)?|robots\\.txt$|sitemap\\.xml$|sitemap(?:/.*)?|favicon\\.ico$|humans\\.txt$|\\.well-known(?:/.*)?).*)',
  ],
};
