import { NextResponse } from 'next/server';
import { readStoredConnection } from '@/db/connectionStore';
import { initializeProvider } from '@/db/providerInit';
import { ensureActiveStorage, resetActiveStorageCache } from '@/db/recordStore';
import { checkMySQLConnection } from '@/db/mysql';

export async function GET() {
  const settings = readStoredConnection();
  if (settings.activeProvider === 'mysql') {
    const status = await checkMySQLConnection();
    return NextResponse.json({ ...status, provider: settings.activeProvider });
  }

  try {
    await ensureActiveStorage();
    return NextResponse.json({
      ok: true,
      message: `${settings.activeProvider} storage is ready.`,
      provider: settings.activeProvider
    });
  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      message: error?.message || 'Storage is not ready.',
      provider: settings.activeProvider
    });
  }
}

export async function POST() {
  try {
    resetActiveStorageCache();
    const settings = readStoredConnection();
    const init = await initializeProvider(settings);

    if (!init.ok) {
      return NextResponse.json(
        { success: false, error: init.message, details: init.details },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: init.message,
      details: init.details,
      provider: settings.activeProvider
    });
  } catch (error: any) {
    console.error('Preparing storage failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Storage could not be prepared.'
      },
      { status: 500 }
    );
  }
}
