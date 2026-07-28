/**
 * Edge-compatible session verification (Web Crypto).
 * Token format matches src/lib/auth.ts: base64url(json).base64url(hmac-sha256)
 */

import {
  ADMIN_COOKIE,
  PUBLIC_COOKIE,
  AdminSessionPayload,
  PublicSessionPayload,
  PublicScope
} from '@/types/auth';

export { ADMIN_COOKIE, PUBLIC_COOKIE };

export function publicPathAllowed(pathname: string, scopes: PublicScope[]): boolean {
  if (pathname.startsWith('/api/records') || pathname.startsWith('/api/sync')) {
    return scopes.includes('records') || scopes.includes('survey') || scopes.includes('dashboard');
  }
  if (pathname.startsWith('/api/template/active')) {
    return scopes.includes('survey') || scopes.includes('dashboard') || scopes.includes('records');
  }
  if (pathname.startsWith('/api/template')) {
    return scopes.includes('survey');
  }
  if (pathname.startsWith('/api/uplift')) {
    return scopes.includes('uplift');
  }
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    return scopes.includes('dashboard');
  }
  if (pathname === '/survey' || pathname.startsWith('/survey/') || pathname.startsWith('/m/survey')) {
    return scopes.includes('survey');
  }
  if (pathname === '/records' || pathname.startsWith('/records/')) {
    return scopes.includes('records');
  }
  if (pathname === '/uplift' || pathname.startsWith('/uplift/')) {
    return scopes.includes('uplift');
  }
  return false;
}

function getSessionSecret(): string {
  // Keep these as direct property access so Next can inline them into Edge middleware.
  const fromSession = process.env.SESSION_SECRET;
  const fromPassword = process.env.ADMIN_PASSWORD;
  const secret = (fromSession || fromPassword || 'profiloox-dev-secret-change-me').trim();
  return secret || 'profiloox-dev-secret-change-me';
}

function b64urlFromBytes(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesFromB64url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function sign(payloadB64: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(getSessionSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return b64urlFromBytes(sig);
}

async function open<T extends { exp: number }>(token: string): Promise<T | null> {
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;
  const expected = await sign(payloadB64);
  if (sig !== expected) return null;

  try {
    const json = new TextDecoder().decode(bytesFromB64url(payloadB64));
    const payload = JSON.parse(json) as T;
    if (!payload?.exp || Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function verifyAdminSessionEdge(
  token: string | undefined
): Promise<AdminSessionPayload | null> {
  if (!token) return null;
  const payload = await open<AdminSessionPayload>(token);
  if (!payload || (payload as any).typ !== 'admin') return null;
  return payload;
}

export async function verifyPublicSessionEdge(
  token: string | undefined
): Promise<PublicSessionPayload | null> {
  if (!token) return null;
  const payload = await open<PublicSessionPayload>(token);
  if (!payload || (payload as any).typ !== 'public') return null;
  if (payload.linkExpiresAt) {
    const linkExp = new Date(payload.linkExpiresAt).getTime();
    if (!Number.isNaN(linkExp) && Date.now() > linkExp) return null;
  }
  return payload;
}

export function isPublicModulePath(pathname: string): boolean {
  return publicPathAllowed(pathname, ['dashboard', 'survey', 'records', 'uplift']);
}

export function pathNeedsAuth(pathname: string): boolean {
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname.startsWith('/access/') ||
    pathname.startsWith('/api/access/') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/icons') ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.json' ||
    pathname === '/sw.js' ||
    pathname === '/profiloo.png' ||
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/auth/logout') ||
    pathname.startsWith('/api/auth/me')
  ) {
    return false;
  }
  return true;
}

export function isAdminOnlyPath(pathname: string): boolean {
  return (
    pathname.startsWith('/settings') ||
    pathname.startsWith('/api/connection') ||
    pathname.startsWith('/api/danger') ||
    pathname.startsWith('/api/public-links') ||
    pathname.startsWith('/api/setup') ||
    pathname.startsWith('/api/auth/public-links')
  );
}

export type SessionKind = 'admin' | 'public' | null;

export async function resolveSession(cookies: {
  get: (name: string) => { value: string } | undefined;
}): Promise<{ kind: SessionKind; scopes: PublicScope[] }> {
  const admin = await verifyAdminSessionEdge(cookies.get(ADMIN_COOKIE)?.value);
  if (admin) return { kind: 'admin', scopes: ['dashboard', 'survey', 'records', 'uplift'] };

  const pub = await verifyPublicSessionEdge(cookies.get(PUBLIC_COOKIE)?.value);
  if (pub) return { kind: 'public', scopes: pub.scopes };

  return { kind: null, scopes: [] };
}
