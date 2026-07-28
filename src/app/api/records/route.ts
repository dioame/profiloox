import { NextRequest, NextResponse } from 'next/server';
import { SurveyRecord } from '@/types';
import { listCentralRecords, upsertCentralRecord } from '@/db/recordStore';
import { lockConnection } from '@/db/connectionStore';

export async function GET() {
  try {
    const data = await listCentralRecords(500);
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

    await upsertCentralRecord(body);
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
