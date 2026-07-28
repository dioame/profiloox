import { NextRequest, NextResponse } from 'next/server';
import { getMySQLPool } from '@/db/mysql';
import { readStoredConnection, unlockConnection } from '@/db/connectionStore';
import { maskConnectionSettings } from '@/lib/connection';

/** Best-effort count of records already stored centrally. */
async function centralRecordCount(): Promise<{ count: number; reachable: boolean }> {
  try {
    const pool = getMySQLPool();
    const [rows] = await pool.query(`SELECT COUNT(*) as total FROM survey_records`);
    const total = Array.isArray(rows) ? Number((rows[0] as any)?.total ?? 0) : 0;
    return { count: total, reachable: true };
  } catch {
    return { count: 0, reachable: false };
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const localRecordCount = Number(body?.localRecordCount ?? 0);
    const stored = readStoredConnection();

    if (localRecordCount > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `This device still holds ${localRecordCount} record(s). Clear or send them before changing providers.`,
          settings: maskConnectionSettings(stored)
        },
        { status: 409 }
      );
    }

    const central = await centralRecordCount();

    if (central.count > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `${central.count} record(s) already exist on ${stored.activeProvider}. The provider stays locked to keep data in one place.`,
          settings: maskConnectionSettings(stored)
        },
        { status: 409 }
      );
    }

    const unlocked = unlockConnection();

    return NextResponse.json({
      success: true,
      message: central.reachable
        ? 'No records found. You can choose a different provider now.'
        : 'Storage was unreachable and no local records exist. Provider selection is open again.',
      settings: maskConnectionSettings(unlocked)
    });
  } catch (error: any) {
    console.error('Unlocking the connection failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not unlock the connection.' },
      { status: 500 }
    );
  }
}
