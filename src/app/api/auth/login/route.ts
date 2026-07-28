import { NextRequest, NextResponse } from 'next/server';
import {
  cookieOptions,
  createAdminSessionToken,
  verifyAdminCredentials
} from '@/lib/auth';
import { ADMIN_COOKIE, adminCredentialsConfigured } from '@/types/auth';

export async function POST(request: NextRequest) {
  try {
    if (!adminCredentialsConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Admin credentials are not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD in .env.'
        },
        { status: 500 }
      );
    }

    const body = await request.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!verifyAdminCredentials(username, password)) {
      return NextResponse.json(
        { success: false, error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken(username);
    const response = NextResponse.json({
      success: true,
      role: 'admin',
      username,
      message: 'Signed in as admin.'
    });

    response.cookies.set(ADMIN_COOKIE, token, cookieOptions(12 * 3600));
    // Clear any public session when admin signs in
    response.cookies.set('px_public', '', { ...cookieOptions(0), maxAge: 0 });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Sign-in failed.' },
      { status: 500 }
    );
  }
}
