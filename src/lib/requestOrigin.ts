import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function originFrom(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Resolve the public origin for absolute URLs (e.g. public share links).
 * Behind reverse proxies, request.url is often http://localhost:3000 —
 * prefer forwarded / non-loopback Host, then APP_URL.
 */
export function getRequestOrigin(request: NextRequest): string {
  const candidates: string[] = [];

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (forwardedHost) {
    const proto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      request.nextUrl.protocol.replace(':', '') ||
      'http';
    candidates.push(`${proto}://${forwardedHost}`);
  }

  const host = request.headers.get('host')?.trim();
  if (host) {
    const proto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      request.nextUrl.protocol.replace(':', '') ||
      'http';
    candidates.push(`${proto}://${host}`);
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer) {
    const fromReferer = originFrom(referer);
    if (fromReferer) candidates.push(fromReferer);
  }

  const fromEnv = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  if (fromEnv) {
    const envOrigin = originFrom(fromEnv);
    if (envOrigin) candidates.push(envOrigin);
  }

  candidates.push(request.nextUrl.origin);

  for (const candidate of candidates) {
    const origin = originFrom(candidate);
    if (!origin) continue;
    try {
      if (!isLoopbackHost(new URL(origin).hostname)) return origin;
    } catch {
      /* keep looking */
    }
  }

  return originFrom(candidates[0] || '') || request.nextUrl.origin;
}

/**
 * Redirect for middleware / route handlers.
 * Must be an absolute URL — Next.js middleware adapter parses Location with NextURL
 * and throws "Invalid URL" for relative paths like `/login`.
 * Uses getRequestOrigin so reverse-proxy / LAN hosts stay correct.
 */
export function redirectToPath(path: string, request: NextRequest): NextResponse {
  const location = path.startsWith('/') ? path : `/${path}`;
  const origin = getRequestOrigin(request);
  return NextResponse.redirect(new URL(location, origin));
}
