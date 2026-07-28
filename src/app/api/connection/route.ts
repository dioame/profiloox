import { NextRequest, NextResponse } from 'next/server';
import { readStoredConnection, writeStoredConnection } from '@/db/connectionStore';
import { mergeConnectionForSave } from '@/db/testConnection';
import { initializeProvider } from '@/db/providerInit';
import { resetActiveStorageCache } from '@/db/recordStore';
import { maskConnectionSettings, sanitizeConnectionSettings } from '@/lib/connection';

export async function GET() {
  const settings = readStoredConnection();
  return NextResponse.json({
    success: true,
    settings: maskConnectionSettings(settings)
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const incoming = sanitizeConnectionSettings(body);
    const stored = readStoredConnection();

    if (stored.locked && incoming.activeProvider !== stored.activeProvider) {
      return NextResponse.json(
        {
          success: false,
          locked: true,
          error: `Encoding already started on ${stored.activeProvider}. The provider cannot be switched while records exist.`,
          settings: maskConnectionSettings(stored)
        },
        { status: 409 }
      );
    }

    const merged = mergeConnectionForSave(incoming, stored);
    const saved = writeStoredConnection(merged);
    resetActiveStorageCache();

    const init = await initializeProvider(saved);
    if (!init.ok) {
      return NextResponse.json(
        {
          success: false,
          error: init.message,
          details: init.details,
          settings: maskConnectionSettings(saved)
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: stored.locked
        ? `Updated ${saved.activeProvider} credentials. ${init.message}`
        : `Saved ${saved.activeProvider} and prepared storage. ${init.message}`,
      details: init.details,
      settings: maskConnectionSettings(saved)
    });
  } catch (error: any) {
    console.error('Saving connection failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not save connection settings.' },
      { status: 500 }
    );
  }
}
