import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSessionToken, verifyPublicSessionToken } from '@/lib/auth';
import { ADMIN_COOKIE, PUBLIC_COOKIE } from '@/types/auth';
import { countUpliftForArea, listUpliftChunk } from '@/db/upliftStore';
import { UPLIFT_DOWNLOAD_CHUNK } from '@/constants/uplift';

function sessionOk() {
  const jar = cookies();
  if (verifyAdminSessionToken(jar.get(ADMIN_COOKIE)?.value)) return true;
  const pub = verifyPublicSessionToken(jar.get(PUBLIC_COOKIE)?.value);
  return Boolean(pub && pub.scopes.includes('uplift'));
}

/** Paginated pack for offline IndexedDB seeding. Omits large card images. */
export async function GET(request: NextRequest) {
  if (!sessionOk()) {
    return NextResponse.json({ success: false, error: 'Sign-in required.' }, { status: 401 });
  }

  try {
    const { searchParams } = request.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(
      1000,
      Math.max(1, Number(searchParams.get('pageSize') || UPLIFT_DOWNLOAD_CHUNK))
    );
    const province = (searchParams.get('province') || '').trim();
    const municipality = (searchParams.get('municipality') || '').trim();
    const filters = {
      ...(province ? { province } : {}),
      ...(municipality ? { municipality } : {})
    };

    const offset = (page - 1) * pageSize;
    const [{ items, total }, areaTotal] = await Promise.all([
      listUpliftChunk(offset, pageSize, filters),
      countUpliftForArea(filters)
    ]);

    // Strip card images from offline pack to keep download lean
    const lean = items.map((h) => ({
      ...h,
      financial: h.financial
        ? {
            ...h.financial,
            card_front: h.financial.card_front ? '[stored]' : '',
            card_back: h.financial.card_back ? '[stored]' : ''
          }
        : null
    }));

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return NextResponse.json({
      success: true,
      items: lean,
      total,
      areaTotal,
      page,
      pageSize,
      totalPages,
      filters: { province: province || null, municipality: municipality || null },
      done: page >= totalPages
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not download uplift pack.' },
      { status: 500 }
    );
  }
}
