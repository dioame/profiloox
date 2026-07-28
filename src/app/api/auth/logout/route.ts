import { NextResponse } from 'next/server';
import { cookieOptions } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';

export async function POST() {
  const response = NextResponse.json({ success: true, message: 'Signed out.' });
  response.cookies.set(ADMIN_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
  response.cookies.set(PUBLIC_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
  return response;
}
