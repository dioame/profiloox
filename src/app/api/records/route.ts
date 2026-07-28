import { NextRequest, NextResponse } from 'next/server';
import { getMySQLPool } from '@/db/mysql';
import { SurveyRecord } from '@/types';
import { flattenRecordRow, recordUpsertValues, UPSERT_RECORD_SQL } from '@/db/recordMapping';
import { ensureRecordsSchema, resetSchemaCache } from '@/db/ensureSchema';
import { lockConnection } from '@/db/connectionStore';

export async function GET() {
  try {
    const pool = getMySQLPool();
    await ensureRecordsSchema(pool);
    const [rows] = await pool.query(
      `SELECT *, 'synced' as sync_status FROM survey_records ORDER BY created_at DESC LIMIT 500`
    );
    const data = Array.isArray(rows) ? (rows as Record<string, any>[]).map(flattenRecordRow) : [];
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error('Loading cloud server records failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'The records at the cloud server could not be loaded.'
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: SurveyRecord = await request.json();

    if (!body.record_id) {
      return NextResponse.json(
        { success: false, error: 'This entry has no Record ID.' },
        { status: 400 }
      );
    }

    const pool = getMySQLPool();
    await ensureRecordsSchema(pool);

    try {
      await pool.execute(UPSERT_RECORD_SQL, recordUpsertValues(body));
    } catch {
      // One retry after forcing a schema refresh (e.g. missing fields_payload column)
      resetSchemaCache();
      await ensureRecordsSchema(pool);
      await pool.execute(UPSERT_RECORD_SQL, recordUpsertValues(body));
    }

    lockConnection();

    return NextResponse.json({
      success: true,
      message: 'The entry was received by the cloud server.',
      record_id: body.record_id
    });
  } catch (error: any) {
    console.error('Saving an entry at the cloud server failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'The entry could not be saved at the cloud server.'
      },
      { status: 500 }
    );
  }
}
