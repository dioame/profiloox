import { NextRequest, NextResponse } from 'next/server';
import { clearAllUpliftHouseholds, countUpliftHouseholds } from '@/db/upliftStore';

/**
 * Permanently delete all Uplift households from server SQLite (.data/uplift.sqlite).
 * Requires confirmation text in the body: { confirm: "DELETE UPLIFT" }
 */
export async function GET() {
  try {
    const total = await countUpliftHouseholds();
    return NextResponse.json({ success: true, total });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not count Uplift households.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE UPLIFT') {
      return NextResponse.json(
        {
          success: false,
          error: 'Type DELETE UPLIFT to confirm wiping Uplift household data.'
        },
        { status: 400 }
      );
    }

    const deleted = await clearAllUpliftHouseholds();

    return NextResponse.json({
      success: true,
      deleted,
      message:
        deleted === 0
          ? 'Uplift server already had no household records.'
          : `Removed ${deleted} Uplift household(s) from the server.`
    });
  } catch (error: any) {
    console.error('Clearing Uplift data failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Uplift data could not be removed.'
      },
      { status: 500 }
    );
  }
}
