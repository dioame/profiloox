import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken } from '@/lib/auth';
import { getRequestOrigin } from '@/lib/requestOrigin';
import {
  deletePublicLink,
  findPublicLinkById,
  publicLinkView,
  revokePublicLink
} from '@/db/publicLinkStore';
import { ADMIN_COOKIE } from '@/types/auth';

function requireAdmin() {
  return verifyAdminSessionToken(cookies().get(ADMIN_COOKIE)?.value);
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  if (!requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const action = body?.action;

  if (action === 'revoke' || action === 'expire') {
    const link = revokePublicLink(context.params.id);
    if (!link) {
      return NextResponse.json({ success: false, error: 'Link not found.' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      message: 'Public link expired.',
      link: publicLinkView(link, getRequestOrigin(request))
    });
  }

  return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  if (!requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
  }

  if (!findPublicLinkById(context.params.id)) {
    return NextResponse.json({ success: false, error: 'Link not found.' }, { status: 404 });
  }

  deletePublicLink(context.params.id);
  return NextResponse.json({ success: true, message: 'Public link deleted.' });
}
