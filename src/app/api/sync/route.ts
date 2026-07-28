import { NextRequest, NextResponse } from 'next/server';
import { getMySQLPool } from '@/db/mysql';
import { SurveyRecord } from '@/types';
import { recordUpsertValues, UPSERT_RECORD_SQL } from '@/db/recordMapping';
import { ensureRecordsSchema, resetSchemaCache } from '@/db/ensureSchema';
import { lockConnection } from '@/db/connectionStore';

export async function POST(request: NextRequest) {
  try {
    const records: SurveyRecord[] = await request.json();

    if (!Array.isArray(records) || records.length === 0) {
      return NextResponse.json(
        { success: true, synced_count: 0, failed_count: 0, message: 'There was nothing to send.' },
        { status: 200 }
      );
    }

    const pool = getMySQLPool();
    await ensureRecordsSchema(pool);

    let synced_count = 0;
    let failed_count = 0;
    const errors: { record_id: string; error: string }[] = [];
    const synced_ids: string[] = [];

    for (const record of records) {
      try {
        await pool.execute(UPSERT_RECORD_SQL, recordUpsertValues(record));
        synced_count++;
        synced_ids.push(record.record_id);
      } catch (err: any) {
        // Retry once after refreshing the table layout
        try {
          resetSchemaCache();
          await ensureRecordsSchema(pool);
          await pool.execute(UPSERT_RECORD_SQL, recordUpsertValues(record));
          synced_count++;
          synced_ids.push(record.record_id);
        } catch (retryErr: any) {
          failed_count++;
          errors.push({
            record_id: record.record_id,
            error: retryErr?.message || err?.message || 'This entry could not be received.'
          });
        }
      }
    }

    if (synced_count > 0) {
      lockConnection();
    }

    return NextResponse.json({
      success: true,
      synced_count,
      failed_count,
      synced_ids,
      errors,
      message: `${synced_count} entries sent, ${failed_count} could not be sent.`
    });
  } catch (error: any) {
    console.error('Sending the saved entries failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'The entries could not be sent right now.'
      },
      { status: 500 }
    );
  }
}
