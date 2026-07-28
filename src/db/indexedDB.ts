import Dexie, { Table } from 'dexie';
import { SurveyRecord } from '@/types';
import {
  hasFinancialAddresses,
  normalizeFinancialList,
  type UpliftHousehold,
  type UpliftSearchParams,
  type UpliftSearchResult
} from '@/types/uplift';

export class SurveyDatabase extends Dexie {
  records!: Table<SurveyRecord, string>;
  upliftHouseholds!: Table<UpliftHousehold, string>;

  constructor() {
    super('SurveyPWA_DB');
    this.version(1).stores({
      records: 'record_id, collection_date, beneficiary_id, pcn_or_ephilid, sync_status, created_at'
    });
    this.version(2).stores({
      records: 'record_id, collection_date, beneficiary_id, pcn_or_ephilid, sync_status, created_at',
      upliftHouseholds:
        'household_id, last_name, first_name, middle_name, birth_date, city_municipality, updated_at, sync_status'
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

/** Replace local uplift cache with a downloaded pack (chunk-friendly). */
export async function clearLocalUpliftHouseholds(): Promise<void> {
  await db.upliftHouseholds.clear();
}

export async function bulkPutLocalUplift(items: UpliftHousehold[]): Promise<void> {
  if (!items.length) return;
  await db.upliftHouseholds.bulkPut(
    items.map((h) => ({
      ...h,
      financial: normalizeFinancialList(h.financial),
      sync_status: h.sync_status || 'synced'
    }))
  );
}

export async function saveLocalUpliftHousehold(household: UpliftHousehold): Promise<void> {
  await db.upliftHouseholds.put({
    ...household,
    financial: normalizeFinancialList(household.financial),
    sync_status: household.sync_status || 'pending',
    updated_at: new Date().toISOString()
  });
}

export async function getLocalUpliftHousehold(id: string): Promise<UpliftHousehold | undefined> {
  const h = await db.upliftHouseholds.get(id);
  if (!h) return undefined;
  return { ...h, financial: normalizeFinancialList(h.financial) };
}

export async function getPendingUpliftUpdates(): Promise<UpliftHousehold[]> {
  const rows = await db.upliftHouseholds.where('sync_status').equals('pending').toArray();
  return rows.map((h) => ({ ...h, financial: normalizeFinancialList(h.financial) }));
}

export async function countLocalUplift(): Promise<number> {
  return db.upliftHouseholds.count();
}

/** Distinct provinces present in this device's offline Uplift pack. */
export async function listLocalUpliftProvinces(): Promise<string[]> {
  const all = await db.upliftHouseholds.toArray();
  const set = new Set<string>();
  for (const h of all) {
    const p = String(h.province || '').trim();
    if (p) set.add(p);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/** Distinct municipalities in the offline pack (optionally filtered by province). */
export async function listLocalUpliftMunicipalities(province?: string): Promise<string[]> {
  const all = await db.upliftHouseholds.toArray();
  const prov = (province || '').trim().toLowerCase();
  const set = new Set<string>();
  for (const h of all) {
    if (prov && String(h.province || '').trim().toLowerCase() !== prov) continue;
    const m = String(h.city_municipality || '').trim();
    if (m) set.add(m);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export async function getLocalUpliftStats(): Promise<{
  total: number;
  pending: number;
  synced: number;
  updated: number;
}> {
  const all = await db.upliftHouseholds.toArray();
  let pending = 0;
  let synced = 0;
  let updated = 0;
  for (const h of all) {
    const hasFsp = hasFinancialAddresses(h);
    if (hasFsp) updated += 1;
    if (h.sync_status === 'pending' || h.sync_status === 'error') pending += 1;
    else if (hasFsp) synced += 1;
  }
  return { total: all.length, pending, synced, updated };
}

function matchesUplift(h: UpliftHousehold, params: UpliftSearchParams): boolean {
  const q = (params.q || '').trim().toLowerCase();
  if (q) {
    const hay = [
      h.first_name,
      h.middle_name,
      h.last_name,
      h.household_id,
      h.birth_date
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  if (params.firstName?.trim()) {
    if (!h.first_name.toLowerCase().includes(params.firstName.trim().toLowerCase())) return false;
  }
  if (params.middleName?.trim()) {
    if (!h.middle_name.toLowerCase().includes(params.middleName.trim().toLowerCase())) return false;
  }
  if (params.lastName?.trim()) {
    if (!h.last_name.toLowerCase().includes(params.lastName.trim().toLowerCase())) return false;
  }
  if (params.birthDate?.trim()) {
    if (h.birth_date !== params.birthDate.trim()) return false;
  }
  if (params.municipality?.trim()) {
    if (!h.city_municipality.toLowerCase().includes(params.municipality.trim().toLowerCase())) {
      return false;
    }
  }
  if (params.province?.trim()) {
    if (!h.province.toLowerCase().includes(params.province.trim().toLowerCase())) {
      return false;
    }
  }
  const hasFsp = hasFinancialAddresses(h);
  if (params.hasFinancial === 'yes' && !hasFsp) return false;
  if (params.hasFinancial === 'no' && hasFsp) return false;
  if (params.syncStatus === 'pending') {
    if (h.sync_status !== 'pending' && h.sync_status !== 'error') return false;
  } else if (params.syncStatus === 'synced') {
    if (!hasFsp || h.sync_status === 'pending' || h.sync_status === 'error') {
      return false;
    }
  } else if (params.syncStatus === 'updated') {
    if (!hasFsp) return false;
  }
  return true;
}

export async function searchLocalUplift(
  params: UpliftSearchParams
): Promise<UpliftSearchResult> {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 25));

  // Prefer indexed last_name prefix when searching by last name alone
  let candidates: UpliftHousehold[];
  const ln = params.lastName?.trim();
  if (ln && !params.q?.trim()) {
    const upper = ln.toUpperCase();
    candidates = await db.upliftHouseholds
      .where('last_name')
      .startsWith(upper)
      .toArray();
  } else {
    candidates = await db.upliftHouseholds.toArray();
  }

  const filtered = candidates
    .map((h) => ({ ...h, financial: normalizeFinancialList(h.financial) }))
    .filter((h) => matchesUplift(h, params))
    .sort((a, b) => {
      const byLast = a.last_name.localeCompare(b.last_name);
      if (byLast !== 0) return byLast;
      return a.first_name.localeCompare(b.first_name);
    });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return { items, total, page, pageSize, totalPages };
}
