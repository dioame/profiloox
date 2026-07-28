import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { readActiveTemplate, writeActiveTemplate } from '@/db/templateStore';
import { sanitizeTemplate } from '@/lib/template';
import { verifyAdminSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE } from '@/types/auth';

/** Load the shared form template for encoders / offline prep. */
export async function GET() {
  try {
    return NextResponse.json({
      success: true,
      template: readActiveTemplate()
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not load the form template.' },
      { status: 500 }
    );
  }
}

/** Admin publishes the current form template for all devices / public links. */
export async function PUT(request: NextRequest) {
  try {
    const admin = verifyAdminSessionToken(cookies().get(ADMIN_COOKIE)?.value);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Admin sign-in required.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const template = writeActiveTemplate(sanitizeTemplate(body));
    return NextResponse.json({
      success: true,
      template,
      message: 'Form template is available for offline devices and shared links.'
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not save the form template.' },
      { status: 500 }
    );
  }
}
