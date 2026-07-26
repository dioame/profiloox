import { NextResponse } from 'next/server';
import { checkMySQLConnection } from '@/db/mysql';
import { ensureRecordsSchema, resetSchemaCache } from '@/db/ensureSchema';

export async function GET() {
  const status = await checkMySQLConnection();
  return NextResponse.json(status);
}

export async function POST() {
  try {
    resetSchemaCache();
    await ensureRecordsSchema();

    return NextResponse.json({
      success: true,
      message:
        'Storage is ready. Survey answers are kept in fields_payload (JSON), so new template questions need no table changes.'
    });
  } catch (error: any) {
    console.error('Preparing the central office storage failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'The central office storage could not be prepared.'
      },
      { status: 500 }
    );
  }
}
