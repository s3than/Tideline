import { defineMiddleware } from 'astro:middleware';
import { getSessionUser, touchSession, deleteSession } from './lib/db';
import { isJellyfinConfigured, JellyfinSessionExpiredError } from './lib/jellyfin/client';
import './lib/setupToken';
import { initScheduler } from './lib/scheduler';
import { revalidateUser } from './lib/auth';
import { revokeLegacyDevice } from './lib/jellyfin/devices';
import { logDistStructure } from './lib/startup-check';
import { json } from './lib/response';

// Log dist structure once at startup
let startupLogged = false;
if (!startupLogged) {
  logDistStructure();
  startupLogged = true;
}

// Initialize scheduler (runs once)
initScheduler();

let legacyRevokeStarted = false;

const PUBLIC = ['/login', '/api/auth/login', '/api/auth/logout'];

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "worker-src blob: 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join('; ');

function setSecurityHeaders(resp: Response): Response {
  resp.headers.set('Content-Security-Policy', CSP);
  resp.headers.set('X-Content-Type-Options', 'nosniff');
  resp.headers.set('Referrer-Policy', 'same-origin');
  return resp;
}

function isSetupPath(pathname: string): boolean {
  return pathname === '/setup' || pathname.startsWith('/api/setup/');
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  // Only log API and auth routes to avoid spam
  if (pathname.startsWith('/api/') || pathname === '/login') {
    console.log('[middleware] Request:', context.request.method, pathname);
  }

  if (!isJellyfinConfigured()) {
    if (!isSetupPath(pathname)) return context.redirect('/setup');
    const resp = await next();
    return setSecurityHeaders(resp);
  }

  if (pathname === '/setup') return context.redirect('/');

  if (!legacyRevokeStarted) {
    legacyRevokeStarted = true;
    void revokeLegacyDevice();
  }

  if (!PUBLIC.includes(pathname)) {
    console.log('[middleware] Protected path, checking auth');
    const token = context.cookies.get('auth')?.value;
    if (!token) {
      console.log('[middleware] No auth token, redirecting to /login');
      return context.redirect('/login');
    }

    const session = getSessionUser(token);
    const user = session && (await revalidateUser(session.user));
    if (!session || !user) {
      console.log('[middleware] Session not valid, clearing cookie and redirecting');
      context.cookies.delete('auth', { path: '/' });
      return context.redirect('/login');
    }

    console.log('[middleware] Auth successful for user:', user.name);
    context.locals.user = user;
    context.locals.jellyfinToken = session.jellyfinToken;
    touchSession(token);

    if (pathname.startsWith('/admin') && !user.isAdministrator) {
      console.log('[middleware] Non-admin accessing /admin, redirecting');
      return context.redirect('/');
    }
  }
  console.log('[middleware] Proceeding to next handler');

  let resp: Response;
  try {
    resp = await next();
  } catch (e) {
    if (!(e instanceof JellyfinSessionExpiredError)) throw e;
    const token = context.cookies.get('auth')?.value;
    if (token) deleteSession(token);
    context.cookies.delete('auth', { path: '/' });
    if (pathname.startsWith('/api/')) return json({ error: e.message }, 401);
    return context.redirect('/login');
  }
  return setSecurityHeaders(resp);
});
