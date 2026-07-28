import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken, verifyPublicSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';
import { getUpliftHousehold, updateUpliftFinancial } from '@/db/upliftStore';
import { EMPTY_FINANCIAL, type UpliftFinancial } from '@/types/uplift';

function sessionOk() {
  const jar = cookies();
  if (verifyAdminSessionToken(jar.get(ADMIN_COOKIE)?.value)) return true;
  const pub = verifyPublicSessionToken(jar.get(PUBLIC_COOKIE)?.value);
  return Boolean(pub && pub.scopes.includes('uplift'));
}

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  if (!sessionOk()) {
    return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
  }

  try {
    const household = await getUpliftHousehold(decodeURIComponent(context.params.id));
    if (!household) {
      return NextResponse.json({ success: false, error: 'Household not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: household });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not load household.' },
      { status: 500 }
    );
  }
}

/** Update financial address only. */
export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  if (!sessionOk()) {
    return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
  }

  try {
    const id = decodeURIComponent(context.params.id);
    const existing = await getUpliftHousehold(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Household not found.' }, { status: 404 });
    }

    const body = await request.json();
    const pcn = String(body?.pcn || '').trim();
    const provider = String(body?.provider || '').trim();
    const account_number = String(body?.account_number || '').trim();
    const account_name = String(body?.account_name || '').trim();
    const is_representative = Boolean(body?.is_representative);
    const remarks = String(body?.remarks || '').trim();
    const updated_by = String(body?.updated_by || '').trim();
    const certified = Boolean(body?.certified);

    if (!provider) {
      return NextResponse.json({ success: false, error: 'Select a provider.' }, { status: 400 });
    }
    if (!account_number) {
      return NextResponse.json({ success: false, error: 'Account number is required.' }, { status: 400 });
    }
    if (!account_name) {
      return NextResponse.json({ success: false, error: 'Account name is required.' }, { status: 400 });
    }
    if (!certified) {
      return NextResponse.json(
        { success: false, error: 'Please certify that the account information is accurate.' },
        { status: 400 }
      );
    }
    if (!updated_by) {
      return NextResponse.json(
        { success: false, error: 'Encoder name is required.' },
        { status: 400 }
      );
    }

    const financial: UpliftFinancial = {
      ...EMPTY_FINANCIAL,
      ...(existing.financial || {}),
      pcn,
      provider,
      account_number,
      account_name,
      is_representative,
      remarks,
      certified,
      updated_by,
      updated_at: new Date().toISOString(),
      card_front: '',
      card_back: ''
    };

    const updated = await updateUpliftFinancial(id, financial);
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not save financial address.' },
      { status: 500 }
    );
  }
}
