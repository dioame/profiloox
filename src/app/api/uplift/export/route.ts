import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken, verifyPublicSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';
import { getUpliftHousehold, listUpliftForExport } from '@/db/upliftStore';
import { householdsToWorkbook, singleHouseholdToWorkbook } from '@/lib/upliftImport';

function requireAdmin() {
  return verifyAdminSessionToken(cookies().get(ADMIN_COOKIE)?.value);
}

function sessionOk() {
  const jar = cookies();
  if (verifyAdminSessionToken(jar.get(ADMIN_COOKIE)?.value)) return { admin: true as const };
  const pub = verifyPublicSessionToken(jar.get(PUBLIC_COOKIE)?.value);
  if (pub && pub.scopes.includes('uplift')) return { admin: false as const };
  return null;
}

/** Admin bulk export, or encoder single-household export via ?id= */
export async function GET(request: NextRequest) {
  const session = sessionOk();
  if (!session) {
    return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
  }

  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get('id');

    if (id) {
      const household = await getUpliftHousehold(id);
      if (!household) {
        return NextResponse.json({ success: false, error: 'Household not found.' }, { status: 404 });
      }
      const buffer = singleHouseholdToWorkbook(household);
      const filename = `uplift_${household.household_id.replace(/[^\w-]+/g, '_')}.xlsx`;
      return new NextResponse(Buffer.from(buffer), {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`
        }
      });
    }

    if (!session.admin && !requireAdmin()) {
      return NextResponse.json(
        { success: false, error: 'Admin sign-in required for bulk export.' },
        { status: 401 }
      );
    }

    const municipality = searchParams.get('municipality') || undefined;
    const province = searchParams.get('province') || undefined;
    const onlyWithFinancial = searchParams.get('financial') === '1';
    const rows = await listUpliftForExport({ municipality, province, onlyWithFinancial });
    const buffer = householdsToWorkbook(rows);
    const stamp = new Date().toISOString().slice(0, 10);
    const scope =
      [municipality, province].filter(Boolean).join('_').replace(/\s+/g, '_').toUpperCase() ||
      'ALL';
    const filename = `uplift_export_${scope}_${stamp}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`
      }
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Export failed.' },
      { status: 500 }
    );
  }
}
