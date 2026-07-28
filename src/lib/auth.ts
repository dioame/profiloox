import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import {
  AdminSessionPayload,
  PublicScope,
  PublicSessionPayload,
  getAdminPassword,
  getAdminUsername,
  getSessionSecret
} from '@/types/auth';

const ADMIN_SESSION_HOURS = 12;
const PUBLIC_SESSION_HOURS = 24;

function b64url(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromB64url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, 'base64');
}

function sign(payloadB64: string): string {
  return b64url(createHmac('sha256', getSessionSecret()).update(payloadB64).digest());
}

function seal(payload: object): string {
  const payloadB64 = b64url(JSON.stringify(payload));
  return `${payloadB64}.${sign(payloadB64)}`;
}

function open<T extends { exp: number }>(token: string): T | null {
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expected = sign(payloadB64);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const payload = JSON.parse(fromB64url(payloadB64).toString('utf8')) as T;
    if (!payload?.exp || Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const expectedUser = getAdminUsername();
  const expectedPass = getAdminPassword();
  if (!expectedUser || !expectedPass) return false;

  const userOk =
    username.length === expectedUser.length &&
    timingSafeEqual(Buffer.from(username), Buffer.from(expectedUser));
  const passOk =
    password.length === expectedPass.length &&
    timingSafeEqual(Buffer.from(password), Buffer.from(expectedPass));

  return userOk && passOk;
}

export function createAdminSessionToken(username: string): string {
  const payload: AdminSessionPayload = {
    typ: 'admin',
    sub: username,
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_HOURS * 3600
  };
  return seal(payload);
}

export function verifyAdminSessionToken(token: string | undefined | null): AdminSessionPayload | null {
  if (!token) return null;
  const payload = open<AdminSessionPayload>(token);
  if (!payload || payload.typ !== 'admin') return null;
  return payload;
}

export function createPublicSessionToken(input: {
  linkId: string;
  label: string;
  scopes: PublicScope[];
  linkExpiresAt: string | null;
}): string {
  let exp = Math.floor(Date.now() / 1000) + PUBLIC_SESSION_HOURS * 3600;
  if (input.linkExpiresAt) {
    const linkExp = Math.floor(new Date(input.linkExpiresAt).getTime() / 1000);
    if (!Number.isNaN(linkExp)) exp = Math.min(exp, linkExp);
  }

  const payload: PublicSessionPayload = {
    typ: 'public',
    linkId: input.linkId,
    label: input.label,
    scopes: input.scopes,
    exp,
    linkExpiresAt: input.linkExpiresAt
  };
  return seal(payload);
}

export function verifyPublicSessionToken(token: string | undefined | null): PublicSessionPayload | null {
  if (!token) return null;
  const payload = open<PublicSessionPayload>(token);
  if (!payload || payload.typ !== 'public') return null;
  if (payload.linkExpiresAt) {
    const linkExp = new Date(payload.linkExpiresAt).getTime();
    if (!Number.isNaN(linkExp) && Date.now() > linkExp) return null;
  }
  return payload;
}

export function createPublicLinkToken(): string {
  return randomBytes(24).toString('hex');
}

export function createLinkId(): string {
  return randomBytes(8).toString('hex');
}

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

function cookieSecure(): boolean {
  // Explicit override for HTTP-by-IP deploys (Secure cookies are dropped on http://)
  const flag = (process.env.COOKIE_SECURE || '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;

  const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  if (appUrl.startsWith('https://')) return true;
  if (appUrl.startsWith('http://')) return false;

  // Default: only require Secure when NODE_ENV=production AND no APP_URL hint
  // Prefer false for typical LAN/IP http deploys unless COOKIE_SECURE=true
  return false;
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: cookieSecure(),
    path: '/',
    maxAge: maxAgeSeconds,
    // Absolute expiry helps browsers keep the cookie across hard refresh
    expires: new Date(Date.now() + maxAgeSeconds * 1000)
  };
}
