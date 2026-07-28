import { NextRequest, NextResponse } from 'next/server';
import { readStoredConnection, unlockConnection } from '@/db/connectionStore';
import { clearCentralRecords } from '@/db/recordStore';
import { maskConnectionSettings } from '@/lib/connection';

/**
 * Permanently delete all survey records from the active storage provider.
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
    const before = await clearCentralRecords();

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
