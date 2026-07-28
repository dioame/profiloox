import { NextRequest, NextResponse } from 'next/server';
import { testConnection } from '@/db/testConnection';
import { sanitizeConnectionSettings } from '@/lib/connection';
import { ConnectionProvider } from '@/types/connection';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const settings = sanitizeConnectionSettings(body);
    const provider = (body?.provider || settings.activeProvider) as ConnectionProvider;
    const result = await testConnection(provider, settings.configs);

    return NextResponse.json({
      success: result.ok,
      ...result
    }, { status: result.ok ? 200 : 400 });
  } catch (error: any) {
    console.error('Testing connection failed:', error);
    return NextResponse.json(
      {
        success: false,
        ok: false,
        message: error?.message || 'Connection test failed.'
      },
      { status: 500 }
    );
  }
}
