import { NextRequest, NextResponse } from 'next/server';
import {
  cookieOptions,
  createPublicSessionToken
} from '@/lib/auth';
import {
  findPublicLinkByToken,
  isPublicLinkActive
} from '@/db/publicLinkStore';
import { PUBLIC_COOKIE } from '@/types/auth';

/** Redeem a public link token into a browser session cookie. */
export async function POST(
  request: NextRequest,
  context: { params: { token: string } }
) {
  try {
    const token = context.params.token;
    const link = findPublicLinkByToken(token);
    if (!link) {
      return NextResponse.json(
        { success: false, error: 'This public link is invalid.' },
        { status: 404 }
      );
    }

    const active = isPublicLinkActive(link);
    if (!active.ok) {
      return NextResponse.json({ success: false, error: active.reason }, { status: 410 });
    }

    const session = createPublicSessionToken({
      linkId: link.id,
      label: link.label,
      scopes: link.scopes,
      linkExpiresAt: link.expiresAt
    });

    const response = NextResponse.json({
      success: true,
      label: link.label,
      scopes: link.scopes,
      expiresAt: link.expiresAt,
      redirectTo: link.scopes.includes('uplift')
        ? '/uplift'
        : link.scopes.includes('dashboard')
          ? '/dashboard'
          : link.scopes.includes('survey')
            ? '/survey'
            : '/records'
    });

    response.cookies.set(PUBLIC_COOKIE, session, cookieOptions(24 * 3600));
    response.cookies.set('px_admin', '', { ...cookieOptions(0), maxAge: 0 });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not open public link.' },
      { status: 500 }
    );
  }
}
