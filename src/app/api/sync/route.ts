import { NextRequest, NextResponse } from 'next/server';
import { SurveyRecord } from '@/types';
import { upsertCentralRecord } from '@/db/recordStore';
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

    let synced_count = 0;
    let failed_count = 0;
    const errors: { record_id: string; error: string }[] = [];
    const synced_ids: string[] = [];

    for (const record of records) {
      try {
        await upsertCentralRecord(record);
        synced_count++;
        synced_ids.push(record.record_id);
      } catch (err: any) {
        failed_count++;
        errors.push({
          record_id: record.record_id,
          error: err?.message || 'This entry could not be received.'
        });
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
