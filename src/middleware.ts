import { NextRequest, NextResponse } from 'next/server';
import {
  isAdminOnlyPath,
  pathNeedsAuth,
  publicPathAllowed,
  resolveSession
} from '@/lib/authEdge';

// Force Next.js to inline these into the Edge middleware bundle.
// Without this, cookie signing can differ between login (Node) and refresh (Edge).
void process.env.SESSION_SECRET;
void process.env.ADMIN_PASSWORD;
void process.env.ADMIN_USERNAME;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Already signed in — never send them back to the login screen
  if (pathname === '/login') {
    const session = await resolveSession(request.cookies);
    if (session.kind === 'admin' || session.kind === 'public') {
      const next = request.nextUrl.searchParams.get('next');
      const target =
        next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!pathNeedsAuth(pathname)) {
    return NextResponse.next();
  }

  const session = await resolveSession(request.cookies);

  if (session.kind === 'admin') {
    return NextResponse.next();
  }

  if (isAdminOnlyPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
    }
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname);
    return NextResponse.redirect(login);
  }

  if (session.kind === 'public' && publicPathAllowed(pathname, session.scopes)) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { success: false, error: 'Sign in required.' },
      { status: 401 }
    );
  }

  const login = new URL('/login', request.url);
  login.searchParams.set('next', pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|profiloo.png|manifest.json|sw.js|icons/).*)'
  ]
};
