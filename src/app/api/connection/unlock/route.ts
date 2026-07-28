import { NextRequest, NextResponse } from 'next/server';
import { readStoredConnection, unlockConnection } from '@/db/connectionStore';
import { countCentralRecords } from '@/db/recordStore';
import { maskConnectionSettings } from '@/lib/connection';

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

    const central = await countCentralRecords();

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
