import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken } from '@/lib/auth';
import { getRequestOrigin } from '@/lib/requestOrigin';
import {
  createPublicLink,
  listPublicLinks,
  publicLinkView
} from '@/db/publicLinkStore';
import { ADMIN_COOKIE, PUBLIC_SCOPES, PublicScope } from '@/types/auth';

function requireAdmin() {
  const token = cookies().get(ADMIN_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}

export async function GET(request: NextRequest) {
  if (!requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
  }

  const origin = getRequestOrigin(request);
  const links = listPublicLinks().map((link) => publicLinkView(link, origin));
  return NextResponse.json({ success: true, links });
}

export async function POST(request: NextRequest) {
  if (!requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const label = String(body?.label || 'Public access').trim();
    const mode = body?.expiryMode === 'timed' ? 'timed' : 'none';
    let expiresAt: string | null = null;

    if (mode === 'timed') {
      const hours = Number(body?.expiresInHours);
      const at = body?.expiresAt ? new Date(body.expiresAt) : null;
      if (at && !Number.isNaN(at.getTime())) {
        expiresAt = at.toISOString();
      } else if (Number.isFinite(hours) && hours > 0) {
        expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      } else {
        return NextResponse.json(
          { success: false, error: 'Choose a valid expiration time.' },
          { status: 400 }
        );
      }
    }

    const scopes: PublicScope[] = Array.isArray(body?.scopes)
      ? body.scopes.filter((s: string) => PUBLIC_SCOPES.includes(s as PublicScope))
      : [...PUBLIC_SCOPES];

    const link = createPublicLink({
      label,
      expiresAt,
      scopes: scopes.length ? scopes : [...PUBLIC_SCOPES]
    });

    return NextResponse.json({
      success: true,
      message: 'Public link created.',
      link: publicLinkView(link, getRequestOrigin(request))
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not create public link.' },
      { status: 500 }
    );
  }
}
