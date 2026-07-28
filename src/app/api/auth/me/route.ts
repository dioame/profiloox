import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  cookieOptions,
  verifyAdminSessionToken,
  verifyPublicSessionToken
} from '@/lib/auth';
import { findPublicLinkById, isPublicLinkActive } from '@/db/publicLinkStore';
import { ADMIN_COOKIE, PUBLIC_COOKIE, adminCredentialsConfigured } from '@/types/auth';

export async function GET() {
  const jar = cookies();
  const admin = verifyAdminSessionToken(jar.get(ADMIN_COOKIE)?.value);
  if (admin) {
    return NextResponse.json({
      success: true,
      role: 'admin',
      username: admin.sub,
      configured: adminCredentialsConfigured()
    });
  }

  const pub = verifyPublicSessionToken(jar.get(PUBLIC_COOKIE)?.value);
  if (pub) {
    const link = findPublicLinkById(pub.linkId);
    const active = link ? isPublicLinkActive(link) : { ok: false, reason: 'Link not found.' };

    if (!active.ok) {
      const response = NextResponse.json({
        success: true,
        role: 'anonymous',
        configured: adminCredentialsConfigured(),
        expired: true,
        message: active.reason
      });
      response.cookies.set(PUBLIC_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
      return response;
    }

    return NextResponse.json({
      success: true,
      role: 'public',
      label: pub.label,
      scopes: pub.scopes,
      linkExpiresAt: pub.linkExpiresAt,
      configured: adminCredentialsConfigured()
    });
  }

  return NextResponse.json({
    success: true,
    role: 'anonymous',
    configured: adminCredentialsConfigured()
  });
}
