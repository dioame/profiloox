import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken, verifyPublicSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';
import { getUpliftHousehold, updateUpliftFinancial } from '@/db/upliftStore';
import {
  EMPTY_FINANCIAL,
  newFinancialId,
  normalizeFinancialList,
  type UpliftFinancial
} from '@/types/uplift';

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

function parseEntryFromBody(body: Record<string, unknown>): UpliftFinancial | null {
  const provider = String(body?.provider || '').trim();
  const account_number = String(body?.account_number || '').trim();
  const account_name = String(body?.account_name || '').trim();
  const updated_by = String(body?.updated_by || '').trim();
  const certified = Boolean(body?.certified);
  const is_representative = Boolean(body?.is_representative);
  const representative_mobile = String(body?.representative_mobile || '').trim();
  const representative_relationship = String(body?.representative_relationship || '').trim();
  if (!provider || !account_number || !account_name || !certified || !updated_by) return null;
  if (is_representative && (!representative_mobile || !representative_relationship)) return null;
  return {
    ...EMPTY_FINANCIAL,
    id: String(body?.id || '') || newFinancialId(),
    pcn: String(body?.pcn || '').trim(),
    provider,
    account_number,
    account_name,
    is_representative,
    representative_mobile: is_representative ? representative_mobile : '',
    representative_relationship: is_representative ? representative_relationship : '',
    remarks: String(body?.remarks || '').trim(),
    certified: true,
    updated_by,
    updated_at: new Date().toISOString(),
    card_front: '',
    card_back: ''
  };
}

/** Update financial address(es). Accepts full array, or a single entry to add/replace by id. */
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
    let nextList: UpliftFinancial[];

    if (Array.isArray(body?.financial)) {
      nextList = normalizeFinancialList(body.financial);
      if (!nextList.length) {
        return NextResponse.json(
          { success: false, error: 'At least one financial address is required.' },
          { status: 400 }
        );
      }
      for (const entry of nextList) {
        if (!entry.provider || !entry.account_number || !entry.account_name || !entry.certified) {
          return NextResponse.json(
            { success: false, error: 'Each bank needs provider, account number, name, and certification.' },
            { status: 400 }
          );
        }
        if (entry.is_representative && !String(entry.representative_mobile || '').trim()) {
          return NextResponse.json(
            { success: false, error: 'Mobile number is required for a representative.' },
            { status: 400 }
          );
        }
        if (entry.is_representative && !String(entry.representative_relationship || '').trim()) {
          return NextResponse.json(
            { success: false, error: 'Relationship is required for a representative.' },
            { status: 400 }
          );
        }
        if (!entry.updated_by) {
          return NextResponse.json(
            { success: false, error: 'Encoder name is required.' },
            { status: 400 }
          );
        }
      }
    } else {
      // Single entry: add new or replace by id (legacy flat body)
      const entry = parseEntryFromBody(body);
      if (!entry) {
        if (!String(body?.provider || '').trim()) {
          return NextResponse.json({ success: false, error: 'Select a provider.' }, { status: 400 });
        }
        if (!String(body?.account_number || '').trim()) {
          return NextResponse.json(
            { success: false, error: 'Account number is required.' },
            { status: 400 }
          );
        }
        if (!String(body?.account_name || '').trim()) {
          return NextResponse.json(
            { success: false, error: 'Account name is required.' },
            { status: 400 }
          );
        }
        if (Boolean(body?.is_representative) && !String(body?.representative_mobile || '').trim()) {
          return NextResponse.json(
            { success: false, error: 'Mobile number is required for a representative.' },
            { status: 400 }
          );
        }
        if (
          Boolean(body?.is_representative) &&
          !String(body?.representative_relationship || '').trim()
        ) {
          return NextResponse.json(
            { success: false, error: 'Relationship is required for a representative.' },
            { status: 400 }
          );
        }
        if (!Boolean(body?.certified)) {
          return NextResponse.json(
            { success: false, error: 'Please certify that the account information is accurate.' },
            { status: 400 }
          );
        }
        return NextResponse.json(
          { success: false, error: 'Encoder name is required.' },
          { status: 400 }
        );
      }

      const current = normalizeFinancialList(existing.financial);
      const idx = current.findIndex((f) => f.id && f.id === entry.id);
      if (idx >= 0) {
        nextList = current.map((f, i) => (i === idx ? entry : f));
      } else {
        nextList = [...current, entry];
      }
    }

    const updated = await updateUpliftFinancial(id, nextList);
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not save financial address.' },
      { status: 500 }
    );
  }
}
