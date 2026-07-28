import Dexie, { Table } from 'dexie';
import { SurveyRecord } from '@/types';

export class SurveyDatabase extends Dexie {
  records!: Table<SurveyRecord, string>;

  constructor() {
    super('SurveyPWA_DB');
    this.version(1).stores({
      records: 'record_id, collection_date, beneficiary_id, pcn_or_ephilid, sync_status, created_at'
    });
  }
}

export const db = new SurveyDatabase();

/**
 * Keep a copy of the record on this device
 */
export async function saveLocalRecord(record: SurveyRecord): Promise<string> {
  const existing = await db.records.get(record.record_id);
  const updatedRecord: SurveyRecord = {
    ...record,
    sync_status: record.sync_status || 'pending',
    created_at: existing?.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  await db.records.put(updatedRecord);
  return record.record_id;
}

/**
 * Get every record on this device, newest first
 */
export async function getAllLocalRecords(): Promise<SurveyRecord[]> {
  return await db.records.orderBy('created_at').reverse().toArray();
}

/**
 * Get the records still waiting to be sent
 */
export async function getPendingRecords(): Promise<SurveyRecord[]> {
  return await db.records.where('sync_status').equals('pending').toArray();
}

/**
 * Mark whether a record reached the cloud server
 */
export async function updateRecordSyncStatus(
  record_id: string,
  status: 'synced' | 'error',
  errorMsg?: string
): Promise<void> {
  await db.records.update(record_id, {
    sync_status: status,
    synced_at: status === 'synced' ? new Date().toISOString() : null,
    sync_error: errorMsg || undefined,
    updated_at: new Date().toISOString()
  });
}

/**
 * Free up space by clearing records already sent
 */
export async function clearSyncedRecords(): Promise<number> {
  const synced = await db.records.where('sync_status').equals('synced').toArray();
  const ids = synced.map((r) => r.record_id);
  await db.records.bulkDelete(ids);
  return ids.length;
}

/**
 * Remove every survey record stored on this device.
 */
export async function clearAllLocalRecords(): Promise<number> {
  const total = await db.records.count();
  await db.records.clear();
  return total;
}

/**
 * Counts shown on the dashboard
 */
export async function getLocalStats(): Promise<{ total: number; synced: number; pending: number }> {
  const total = await db.records.count();
  const synced = await db.records.where('sync_status').equals('synced').count();
  const pending = await db.records.where('sync_status').equals('pending').count();
  return { total, synced, pending };
}
