import fs from 'fs';
import path from 'path';
import { createClient, Client } from '@libsql/client';
import type {
  UpliftFinancial,
  UpliftHousehold,
  UpliftSearchParams,
  UpliftSearchResult
} from '@/types/uplift';
import { normalizeFinancialList } from '@/types/uplift';

const UPLIFT_DB_PATH = path.join(process.cwd(), '.data', 'uplift.sqlite');

const DDL = `
  CREATE TABLE IF NOT EXISTS uplift_households (
    household_id TEXT NOT NULL PRIMARY KEY,
    first_name TEXT NOT NULL DEFAULT '',
    middle_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '',
    suffix TEXT NOT NULL DEFAULT '',
    birth_date TEXT NOT NULL DEFAULT '',
    barangay TEXT NOT NULL DEFAULT '',
    city_municipality TEXT NOT NULL DEFAULT '',
    province TEXT NOT NULL DEFAULT '',
    other_address TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL DEFAULT '',
    payout_site TEXT NOT NULL DEFAULT '',
    claimant TEXT NOT NULL DEFAULT '',
    payout_master TEXT NOT NULL DEFAULT '',
    encoded_by TEXT NOT NULL DEFAULT '',
    import_batch TEXT NOT NULL DEFAULT '',
    financial_payload TEXT NULL,
    imported_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  )
`;

let schemaReady = false;

function openUpliftDb(): Client {
  const dir = path.dirname(UPLIFT_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const fileUrl = `file:${UPLIFT_DB_PATH.replace(/\\/g, '/')}`;
  return createClient({ url: fileUrl });
}

async function ensureSchema(client: Client): Promise<void> {
  if (schemaReady) return;
  await client.execute(DDL);
  await client.execute(
    'CREATE INDEX IF NOT EXISTS idx_uplift_names ON uplift_households(last_name, first_name, middle_name)'
  );
  await client.execute(
    'CREATE INDEX IF NOT EXISTS idx_uplift_birth ON uplift_households(birth_date)'
  );
  await client.execute(
    'CREATE INDEX IF NOT EXISTS idx_uplift_muni ON uplift_households(city_municipality)'
  );
  schemaReady = true;
}

function parseFinancial(raw: unknown): UpliftFinancial[] {
  return normalizeFinancialList(raw);
}

function rowToHousehold(row: Record<string, any>): UpliftHousehold {
  return {
    household_id: String(row.household_id || ''),
    first_name: String(row.first_name || ''),
    middle_name: String(row.middle_name || ''),
    last_name: String(row.last_name || ''),
    suffix: String(row.suffix || ''),
    birth_date: String(row.birth_date || ''),
    barangay: String(row.barangay || ''),
    city_municipality: String(row.city_municipality || ''),
    province: String(row.province || ''),
    other_address: String(row.other_address || ''),
    status: String(row.status || ''),
    paid_at: String(row.paid_at || ''),
    payout_site: String(row.payout_site || ''),
    claimant: String(row.claimant || ''),
    payout_master: String(row.payout_master || ''),
    encoded_by: String(row.encoded_by || ''),
    import_batch: String(row.import_batch || ''),
    imported_at: String(row.imported_at || ''),
    updated_at: String(row.updated_at || ''),
    financial: parseFinancial(row.financial_payload),
    sync_status: 'synced'
  };
}

function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = openUpliftDb();
  return (async () => {
    try {
      await ensureSchema(client);
      return await fn(client);
    } finally {
      client.close();
    }
  })();
}

export async function countUpliftHouseholds(): Promise<number> {
  return withClient(async (client) => {
    const result = await client.execute('SELECT COUNT(*) AS c FROM uplift_households');
    return Number(result.rows[0]?.c || 0);
  });
}

/** Permanently delete every household row from local uplift SQLite. */
export async function clearAllUpliftHouseholds(): Promise<number> {
  return withClient(async (client) => {
    const before = await client.execute('SELECT COUNT(*) AS c FROM uplift_households');
    const count = Number(before.rows[0]?.c || 0);
    if (count > 0) {
      await client.execute('DELETE FROM uplift_households');
    }
    return count;
  });
}

/** Households that already have a financial address on the server. */
export async function countUpliftWithFinancial(): Promise<number> {
  return withClient(async (client) => {
    const result = await client.execute(
      `SELECT COUNT(*) AS c FROM uplift_households
       WHERE financial_payload IS NOT NULL
         AND financial_payload != ''
         AND financial_payload != 'null'`
    );
    return Number(result.rows[0]?.c || 0);
  });
}

export async function getUpliftHousehold(id: string): Promise<UpliftHousehold | null> {
  return withClient(async (client) => {
    const result = await client.execute({
      sql: 'SELECT * FROM uplift_households WHERE household_id = ? LIMIT 1',
      args: [id]
    });
    const row = result.rows[0];
    return row ? rowToHousehold(row as Record<string, any>) : null;
  });
}

export async function searchUpliftHouseholds(
  params: UpliftSearchParams
): Promise<UpliftSearchResult> {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 25));
  const offset = (page - 1) * pageSize;

  const where: string[] = [];
  const args: Array<string | number> = [];

  const q = (params.q || '').trim();
  if (q) {
    const like = `%${q}%`;
    where.push(
      `(first_name LIKE ? OR middle_name LIKE ? OR last_name LIKE ? OR household_id LIKE ? OR birth_date LIKE ?)`
    );
    args.push(like, like, like, like, like);
  }

  if (params.firstName?.trim()) {
    where.push('first_name LIKE ?');
    args.push(`%${params.firstName.trim()}%`);
  }
  if (params.middleName?.trim()) {
    where.push('middle_name LIKE ?');
    args.push(`%${params.middleName.trim()}%`);
  }
  if (params.lastName?.trim()) {
    where.push('last_name LIKE ?');
    args.push(`%${params.lastName.trim()}%`);
  }
  if (params.birthDate?.trim()) {
    where.push('birth_date = ?');
    args.push(params.birthDate.trim());
  }
  if (params.municipality?.trim()) {
    where.push('city_municipality LIKE ?');
    args.push(`%${params.municipality.trim()}%`);
  }
  if (params.province?.trim()) {
    where.push('province LIKE ?');
    args.push(`%${params.province.trim()}%`);
  }
  if (params.hasFinancial === 'yes') {
    where.push(`financial_payload IS NOT NULL AND financial_payload != '' AND financial_payload != 'null'`);
  } else if (params.hasFinancial === 'no') {
    where.push(`(financial_payload IS NULL OR financial_payload = '' OR financial_payload = 'null')`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  return withClient(async (client) => {
    const countResult = await client.execute({
      sql: `SELECT COUNT(*) AS c FROM uplift_households ${whereSql}`,
      args
    });
    const total = Number(countResult.rows[0]?.c || 0);

    const listResult = await client.execute({
      sql: `SELECT * FROM uplift_households ${whereSql}
            ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE
            LIMIT ? OFFSET ?`,
      args: [...args, pageSize, offset]
    });

    const items = listResult.rows.map((row) => rowToHousehold(row as Record<string, any>));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return { items, total, page, pageSize, totalPages };
  });
}

export async function bulkUpsertUpliftHouseholds(
  rows: Array<
    Omit<UpliftHousehold, 'financial' | 'sync_status'> & {
      financial?: UpliftFinancial[] | UpliftFinancial | null;
    }
  >
): Promise<{ inserted: number; updated: number }> {
  if (!rows.length) return { inserted: 0, updated: 0 };

  return withClient(async (client) => {
    let inserted = 0;
    let updated = 0;

    // Process in chunks to avoid huge transactions
    const CHUNK = 200;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      await client.execute('BEGIN');
      try {
        for (const row of chunk) {
          const existing = await client.execute({
            sql: 'SELECT household_id, financial_payload FROM uplift_households WHERE household_id = ?',
            args: [row.household_id]
          });
          const isUpdate = existing.rows.length > 0;
          const list =
            row.financial === undefined
              ? null
              : normalizeFinancialList(row.financial);
          const keepFinancial =
            isUpdate && row.financial === undefined
              ? existing.rows[0].financial_payload
              : list && list.length
                ? JSON.stringify(list)
                : isUpdate
                  ? existing.rows[0].financial_payload
                  : null;

          await client.execute({
            sql: `
              INSERT INTO uplift_households (
                household_id, first_name, middle_name, last_name, suffix, birth_date,
                barangay, city_municipality, province, other_address, status, paid_at,
                payout_site, claimant, payout_master, encoded_by, import_batch,
                financial_payload, imported_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(household_id) DO UPDATE SET
                first_name = excluded.first_name,
                middle_name = excluded.middle_name,
                last_name = excluded.last_name,
                suffix = excluded.suffix,
                birth_date = excluded.birth_date,
                barangay = excluded.barangay,
                city_municipality = excluded.city_municipality,
                province = excluded.province,
                other_address = excluded.other_address,
                status = excluded.status,
                paid_at = excluded.paid_at,
                payout_site = excluded.payout_site,
                claimant = excluded.claimant,
                payout_master = excluded.payout_master,
                encoded_by = excluded.encoded_by,
                import_batch = excluded.import_batch,
                financial_payload = COALESCE(excluded.financial_payload, uplift_households.financial_payload),
                imported_at = excluded.imported_at,
                updated_at = excluded.updated_at
            `,
            args: [
              row.household_id,
              row.first_name,
              row.middle_name,
              row.last_name,
              row.suffix,
              row.birth_date,
              row.barangay,
              row.city_municipality,
              row.province,
              row.other_address,
              row.status,
              row.paid_at,
              row.payout_site,
              row.claimant,
              row.payout_master,
              row.encoded_by,
              row.import_batch,
              keepFinancial,
              row.imported_at,
              row.updated_at
            ]
          });

          if (isUpdate) updated += 1;
          else inserted += 1;
        }
        await client.execute('COMMIT');
      } catch (err) {
        await client.execute('ROLLBACK');
        throw err;
      }
    }

    return { inserted, updated };
  });
}

/** Create a walk-in / non-masterlist beneficiary. Fails if HHID already exists. */
export async function createUpliftHousehold(
  input: Partial<UpliftHousehold> & {
    first_name: string;
    last_name: string;
  }
): Promise<UpliftHousehold> {
  const now = new Date().toISOString();
  const householdId = String(input.household_id || '').trim() || generateManualHouseholdId();

  const row: UpliftHousehold = {
    household_id: householdId,
    first_name: String(input.first_name || '').trim(),
    middle_name: String(input.middle_name || '').trim(),
    last_name: String(input.last_name || '').trim(),
    suffix: String(input.suffix || '').trim(),
    birth_date: String(input.birth_date || '').trim(),
    barangay: String(input.barangay || '').trim(),
    city_municipality: String(input.city_municipality || '').trim(),
    province: String(input.province || '').trim(),
    other_address: String(input.other_address || '').trim(),
    status: String(input.status || 'WALK-IN').trim() || 'WALK-IN',
    paid_at: '',
    payout_site: '',
    claimant: '',
    payout_master: '',
    encoded_by: String(input.encoded_by || '').trim(),
    import_batch: String(input.import_batch || 'manual').trim() || 'manual',
    imported_at: now,
    updated_at: now,
    financial: normalizeFinancialList(input.financial),
    sync_status: 'synced'
  };

  if (!row.first_name || !row.last_name) {
    throw new Error('First name and last name are required.');
  }
  if (!row.birth_date) {
    throw new Error('Birth date is required.');
  }
  if (!row.city_municipality || !row.province) {
    throw new Error('Province and municipality are required.');
  }

  return withClient(async (client) => {
    const existing = await client.execute({
      sql: 'SELECT household_id FROM uplift_households WHERE household_id = ? LIMIT 1',
      args: [row.household_id]
    });
    if (existing.rows.length) {
      throw new Error(`Household ID ${row.household_id} already exists.`);
    }

    await client.execute({
      sql: `
        INSERT INTO uplift_households (
          household_id, first_name, middle_name, last_name, suffix, birth_date,
          barangay, city_municipality, province, other_address, status, paid_at,
          payout_site, claimant, payout_master, encoded_by, import_batch,
          financial_payload, imported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        row.household_id,
        row.first_name,
        row.middle_name,
        row.last_name,
        row.suffix,
        row.birth_date,
        row.barangay,
        row.city_municipality,
        row.province,
        row.other_address,
        row.status,
        row.paid_at,
        row.payout_site,
        row.claimant,
        row.payout_master,
        row.encoded_by,
        row.import_batch,
        row.financial.length ? JSON.stringify(row.financial) : null,
        row.imported_at,
        row.updated_at
      ]
    });

    return row;
  });
}

function generateManualHouseholdId(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `WLK-${stamp}-${rand}`;
}

export async function updateUpliftFinancial(
  householdId: string,
  financial: UpliftFinancial[] | UpliftFinancial
): Promise<UpliftHousehold | null> {
  return withClient(async (client) => {
    const now = new Date().toISOString();
    const list = normalizeFinancialList(financial).map((f) => ({
      ...f,
      updated_at: f.updated_at || now
    }));
    const result = await client.execute({
      sql: `
        UPDATE uplift_households
        SET financial_payload = ?, updated_at = ?
        WHERE household_id = ?
      `,
      args: [list.length ? JSON.stringify(list) : null, now, householdId]
    });
    const affected = Number((result as any).rowsAffected ?? 0);
    if (!affected) {
      // Some libsql builds omit rowsAffected — verify by read
      const check = await client.execute({
        sql: 'SELECT household_id FROM uplift_households WHERE household_id = ?',
        args: [householdId]
      });
      if (!check.rows.length) return null;
    }
    const refreshed = await client.execute({
      sql: 'SELECT * FROM uplift_households WHERE household_id = ?',
      args: [householdId]
    });
    return refreshed.rows[0]
      ? rowToHousehold(refreshed.rows[0] as Record<string, any>)
      : null;
  });
}

export async function listUpliftForExport(params?: {
  municipality?: string;
  province?: string;
  onlyWithFinancial?: boolean;
}): Promise<UpliftHousehold[]> {
  const where: string[] = [];
  const args: string[] = [];

  if (params?.province?.trim()) {
    where.push('province = ?');
    args.push(params.province.trim());
  }
  if (params?.municipality?.trim()) {
    where.push('city_municipality = ?');
    args.push(params.municipality.trim());
  }
  if (params?.onlyWithFinancial) {
    where.push(`financial_payload IS NOT NULL AND financial_payload != '' AND financial_payload != 'null'`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  return withClient(async (client) => {
    const result = await client.execute({
      sql: `SELECT * FROM uplift_households ${whereSql}
            ORDER BY city_municipality COLLATE NOCASE, last_name COLLATE NOCASE, first_name COLLATE NOCASE`,
      args
    });
    return result.rows.map((row) => rowToHousehold(row as Record<string, any>));
  });
}

export async function countUpliftForExport(params?: {
  municipality?: string;
  province?: string;
  onlyWithFinancial?: boolean;
}): Promise<number> {
  const where: string[] = [];
  const args: string[] = [];

  if (params?.province?.trim()) {
    where.push('province = ?');
    args.push(params.province.trim());
  }
  if (params?.municipality?.trim()) {
    where.push('city_municipality = ?');
    args.push(params.municipality.trim());
  }
  if (params?.onlyWithFinancial) {
    where.push(`financial_payload IS NOT NULL AND financial_payload != '' AND financial_payload != 'null'`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  return withClient(async (client) => {
    const result = await client.execute({
      sql: `SELECT COUNT(*) AS c FROM uplift_households ${whereSql}`,
      args
    });
    return Number(result.rows[0]?.c || 0);
  });
}

export async function listUpliftChunk(
  offset: number,
  limit: number,
  filters?: { province?: string; municipality?: string }
): Promise<{ items: UpliftHousehold[]; total: number }> {
  const where: string[] = [];
  const args: Array<string | number> = [];

  if (filters?.province?.trim()) {
    where.push('province = ?');
    args.push(filters.province.trim());
  }
  if (filters?.municipality?.trim()) {
    where.push('city_municipality = ?');
    args.push(filters.municipality.trim());
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  return withClient(async (client) => {
    const countResult = await client.execute({
      sql: `SELECT COUNT(*) AS c FROM uplift_households ${whereSql}`,
      args
    });
    const total = Number(countResult.rows[0]?.c || 0);
    const result = await client.execute({
      sql: `SELECT * FROM uplift_households ${whereSql}
            ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE
            LIMIT ? OFFSET ?`,
      args: [...args, limit, offset]
    });
    return {
      items: result.rows.map((row) => rowToHousehold(row as Record<string, any>)),
      total
    };
  });
}

export async function listProvinces(): Promise<string[]> {
  return withClient(async (client) => {
    const result = await client.execute(`
      SELECT DISTINCT province AS p FROM uplift_households
      WHERE province != ''
      ORDER BY province COLLATE NOCASE
    `);
    return result.rows.map((r) => String(r.p || '')).filter(Boolean);
  });
}

export async function listMunicipalities(province?: string): Promise<string[]> {
  return withClient(async (client) => {
    if (province?.trim()) {
      const result = await client.execute({
        sql: `
          SELECT DISTINCT city_municipality AS m FROM uplift_households
          WHERE city_municipality != '' AND province = ?
          ORDER BY city_municipality COLLATE NOCASE
        `,
        args: [province.trim()]
      });
      return result.rows.map((r) => String(r.m || '')).filter(Boolean);
    }

    const result = await client.execute(`
      SELECT DISTINCT city_municipality AS m FROM uplift_households
      WHERE city_municipality != ''
      ORDER BY city_municipality COLLATE NOCASE
    `);
    return result.rows.map((r) => String(r.m || '')).filter(Boolean);
  });
}

export async function countUpliftForArea(filters?: {
  province?: string;
  municipality?: string;
}): Promise<number> {
  const where: string[] = [];
  const args: string[] = [];
  if (filters?.province?.trim()) {
    where.push('province = ?');
    args.push(filters.province.trim());
  }
  if (filters?.municipality?.trim()) {
    where.push('city_municipality = ?');
    args.push(filters.municipality.trim());
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return withClient(async (client) => {
    const result = await client.execute({
      sql: `SELECT COUNT(*) AS c FROM uplift_households ${whereSql}`,
      args
    });
    return Number(result.rows[0]?.c || 0);
  });
}
