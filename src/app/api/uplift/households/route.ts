import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken, verifyPublicSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';
import {
  bulkUpsertUpliftHouseholds,
  countUpliftHouseholds,
  countUpliftWithFinancial,
  createUpliftHousehold,
  listMunicipalities,
  listProvinces,
  searchUpliftHouseholds
} from '@/db/upliftStore';
import { parseUpliftWorkbook } from '@/lib/upliftImport';
import { UPLIFT_PAGE_SIZE } from '@/constants/uplift';

function sessionOk() {
  const jar = cookies();
  if (verifyAdminSessionToken(jar.get(ADMIN_COOKIE)?.value)) return { admin: true as const };
  const pub = verifyPublicSessionToken(jar.get(PUBLIC_COOKIE)?.value);
  if (pub && pub.scopes.includes('uplift')) return { admin: false as const };
  return null;
}

function requireAdmin() {
  return verifyAdminSessionToken(cookies().get(ADMIN_COOKIE)?.value);
}

export async function GET(request: NextRequest) {
  if (!sessionOk()) {
    return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
  }

  try {
    const { searchParams } = request.nextUrl;
    if (searchParams.get('meta') === '1') {
      const province = (searchParams.get('province') || '').trim();
      const [total, withFinancial, provinces, municipalities] = await Promise.all([
        countUpliftHouseholds(),
        countUpliftWithFinancial(),
        listProvinces(),
        listMunicipalities(province || undefined)
      ]);
      return NextResponse.json({
        success: true,
        total,
        withFinancial,
        provinces,
        municipalities
      });
    }

    const result = await searchUpliftHouseholds({
      q: searchParams.get('q') || undefined,
      firstName: searchParams.get('firstName') || undefined,
      middleName: searchParams.get('middleName') || undefined,
      lastName: searchParams.get('lastName') || undefined,
      birthDate: searchParams.get('birthDate') || undefined,
      municipality: searchParams.get('municipality') || undefined,
      province: searchParams.get('province') || undefined,
      hasFinancial: (searchParams.get('hasFinancial') as 'all' | 'yes' | 'no') || 'all',
      page: Number(searchParams.get('page') || 1),
      pageSize: Number(searchParams.get('pageSize') || UPLIFT_PAGE_SIZE)
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not load households.' },
      { status: 500 }
    );
  }
}

/**
 * - multipart/form-data: Admin Excel import (field "file")
 * - application/json: Create walk-in beneficiary (admin or public uplift)
 */
export async function POST(request: NextRequest) {
  const contentType = request.headers.get('content-type') || '';

  // Walk-in / manual beneficiary (not on masterlist)
  if (contentType.includes('application/json')) {
    if (!sessionOk()) {
      return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
    }
    try {
      const body = await request.json().catch(() => ({}));
      const created = await createUpliftHousehold({
        household_id: body.household_id,
        first_name: body.first_name,
        middle_name: body.middle_name,
        last_name: body.last_name,
        suffix: body.suffix,
        birth_date: body.birth_date,
        barangay: body.barangay,
        city_municipality: body.city_municipality,
        province: body.province,
        other_address: body.other_address,
        encoded_by: body.encoded_by,
        status: body.status || 'WALK-IN',
        import_batch: body.import_batch || 'manual',
        financial: body.financial
      });
      return NextResponse.json({
        success: true,
        data: created,
        message: `Added beneficiary ${created.household_id} (not on masterlist).`
      });
    } catch (error: any) {
      const msg = error?.message || 'Could not add beneficiary.';
      const status = /already exists/i.test(msg) ? 409 : 400;
      return NextResponse.json({ success: false, error: msg }, { status });
    }
  }

  // Admin Excel import
  if (!requireAdmin()) {
    return NextResponse.json({ success: false, error: 'Admin sign-in required.' }, { status: 401 });
  }

  try {
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { success: false, error: 'Upload an Excel file as multipart/form-data, or POST JSON to add a walk-in.' },
        { status: 400 }
      );
    }

    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, error: 'Missing file.' }, { status: 400 });
    }

    const name = (file as File).name || 'import.xlsx';
    if (!/\.(xlsx|xls)$/i.test(name)) {
      return NextResponse.json(
        { success: false, error: 'Only .xlsx / .xls files are supported.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await (file as File).arrayBuffer());
    const batch = `${new Date().toISOString().slice(0, 10)}_${name}`;
    const rows = parseUpliftWorkbook(buffer, batch);

    if (!rows.length) {
      return NextResponse.json(
        { success: false, error: 'No household rows found in the workbook.' },
        { status: 400 }
      );
    }

    const result = await bulkUpsertUpliftHouseholds(rows);
    const total = await countUpliftHouseholds();

    return NextResponse.json({
      success: true,
      imported: rows.length,
      inserted: result.inserted,
      updated: result.updated,
      total,
      batch,
      message: `Imported ${rows.length} households (${result.inserted} new, ${result.updated} updated).`
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Import failed.' },
      { status: 500 }
    );
  }
}
