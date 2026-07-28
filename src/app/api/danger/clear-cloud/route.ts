import { NextRequest, NextResponse } from 'next/server';
import { getMySQLPool } from '@/db/mysql';
import { ensureRecordsSchema } from '@/db/ensureSchema';
import { readStoredConnection, unlockConnection } from '@/db/connectionStore';
import { maskConnectionSettings } from '@/lib/connection';

/**
 * Permanently delete all survey records from the cloud server.
 * Requires confirmation text in the body: { confirm: "DELETE CLOUD" }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE CLOUD') {
      return NextResponse.json(
        {
          success: false,
          error: 'Type DELETE CLOUD to confirm wiping cloud server records.'
        },
        { status: 400 }
      );
    }

    const localRecordCount = Number(body?.localRecordCount ?? 0);
    const pool = getMySQLPool();
    await ensureRecordsSchema(pool);

    const [beforeRows] = await pool.query(`SELECT COUNT(*) as total FROM survey_records`);
    const before = Array.isArray(beforeRows) ? Number((beforeRows[0] as any)?.total ?? 0) : 0;

    await pool.query(`DELETE FROM survey_records`);

    let unlocked = false;
    let settings = readStoredConnection();

    if (localRecordCount <= 0) {
      settings = unlockConnection();
      unlocked = true;
    }

    return NextResponse.json({
      success: true,
      deleted: before,
      unlocked,
      message:
        before === 0
          ? 'Cloud server already had no survey records.'
          : `Removed ${before} record(s) from the cloud server.${
              unlocked ? ' Provider selection is open again.' : ''
            }`,
      settings: maskConnectionSettings(settings)
    });
  } catch (error: any) {
    console.error('Clearing cloud server records failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Cloud server records could not be removed.'
      },
      { status: 500 }
    );
  }
}
