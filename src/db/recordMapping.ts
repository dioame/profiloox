import { SurveyRecord } from '@/types';

/** All form answers live in this JSON column — add template fields without changing the table. */
export const FIELDS_PAYLOAD_COLUMN = 'fields_payload';

/** Older installs used this name for custom answers only. */
const LEGACY_EXTRA_COLUMN = 'extra_data';

const STATUS_KEYS = new Set([
  'sync_status',
  'synced_at',
  'sync_error',
  'created_at',
  'updated_at',
  FIELDS_PAYLOAD_COLUMN,
  LEGACY_EXTRA_COLUMN
]);

/** System columns on the row itself (not part of the survey answers). */
const ROW_META_KEYS = new Set([
  'record_id',
  'collection_date',
  'synced_at',
  'created_at',
  'updated_at',
  FIELDS_PAYLOAD_COLUMN,
  LEGACY_EXTRA_COLUMN,
  'sync_status'
]);

/**
 * Pull every answer off the survey record into a plain object for JSON storage.
 * Status / timestamp fields are left out.
 */
export function buildFieldsPayload(record: SurveyRecord): Record<string, string> {
  const payload: Record<string, string> = {};

  for (const [key, value] of Object.entries(record)) {
    if (STATUS_KEYS.has(key)) continue;
    if (key === 'record_id') continue;
    payload[key] = value === undefined || value === null ? '' : String(value);
  }

  return payload;
}

export function recordUpsertValues(record: SurveyRecord): [string, string, string | null] {
  const payload = buildFieldsPayload(record);
  const collectionDate = String(payload.collection_date || '').trim() || null;
  return [record.record_id, JSON.stringify(payload), collectionDate];
}

export const UPSERT_RECORD_SQL = `
  INSERT INTO survey_records (
    record_id,
    ${FIELDS_PAYLOAD_COLUMN},
    collection_date,
    synced_at
  ) VALUES (?, ?, ?, NOW())
  ON DUPLICATE KEY UPDATE
    ${FIELDS_PAYLOAD_COLUMN} = VALUES(${FIELDS_PAYLOAD_COLUMN}),
    collection_date = VALUES(collection_date),
    synced_at = NOW()
`;

function parseJsonObject(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Rebuild a flat survey record from a stored row.
 * Prefers fields_payload; falls back to legacy columns + extra_data for older rows.
 */
export function flattenRecordRow(row: Record<string, any>): Record<string, any> {
  const payload = {
    ...parseJsonObject(row[LEGACY_EXTRA_COLUMN]),
    ...parseJsonObject(row[FIELDS_PAYLOAD_COLUMN])
  };

  const flat: Record<string, any> = {
    record_id: row.record_id,
    ...payload
  };

  // Fill gaps from legacy fixed columns when payload is empty / partial
  for (const [key, value] of Object.entries(row)) {
    if (ROW_META_KEYS.has(key)) continue;
    if (flat[key] === undefined || flat[key] === null || flat[key] === '') {
      if (value !== undefined && value !== null && value !== '') {
        flat[key] = value;
      }
    }
  }

  if (!flat.collection_date && row.collection_date) {
    flat.collection_date = row.collection_date;
  }

  if (row.sync_status) flat.sync_status = row.sync_status;
  if (row.synced_at) flat.synced_at = row.synced_at;
  if (row.created_at) flat.created_at = row.created_at;
  if (row.updated_at) flat.updated_at = row.updated_at;

  return flat;
}

/** @deprecated Use recordUpsertValues — kept only so older imports do not break mid-deploy. */
export function recordValues(record: SurveyRecord): (string | null)[] {
  return recordUpsertValues(record);
}
