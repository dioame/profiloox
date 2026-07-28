import { Client as PgClient } from 'pg';
import { MongoClient } from 'mongodb';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { SurveyRecord } from '@/types';
import { ConnectionSettings } from '@/types/connection';
import { readStoredConnection } from '@/db/connectionStore';
import { createMysqlPoolFromConfig, resetMysqlPool } from '@/db/mysql';
import { ensureRecordsSchema, resetSchemaCache } from '@/db/ensureSchema';
import {
  flattenRecordRow,
  recordUpsertValues,
  UPSERT_RECORD_SQL,
  FIELDS_PAYLOAD_COLUMN
} from '@/db/recordMapping';
import { openSqliteFile, openTurso } from '@/db/sqlite';
import { initializeProvider } from '@/db/providerInit';

const SQLITE_UPSERT_SQL = `
  INSERT INTO survey_records (
    record_id,
    ${FIELDS_PAYLOAD_COLUMN},
    collection_date,
    synced_at,
    updated_at
  ) VALUES (?, ?, ?, datetime('now'), datetime('now'))
  ON CONFLICT(record_id) DO UPDATE SET
    ${FIELDS_PAYLOAD_COLUMN} = excluded.${FIELDS_PAYLOAD_COLUMN},
    collection_date = excluded.collection_date,
    synced_at = datetime('now'),
    updated_at = datetime('now')
`;

const PG_UPSERT_SQL = `
  INSERT INTO survey_records (
    record_id,
    ${FIELDS_PAYLOAD_COLUMN},
    collection_date,
    synced_at,
    updated_at
  ) VALUES ($1, $2::jsonb, $3, NOW(), NOW())
  ON CONFLICT (record_id) DO UPDATE SET
    ${FIELDS_PAYLOAD_COLUMN} = EXCLUDED.${FIELDS_PAYLOAD_COLUMN},
    collection_date = EXCLUDED.collection_date,
    synced_at = NOW(),
    updated_at = NOW()
`;

let storageReadyKey = '';

function activeSettings(): ConnectionSettings {
  return readStoredConnection();
}

function settingsKey(settings: ConnectionSettings): string {
  return `${settings.activeProvider}:${settings.updatedAt}`;
}

async function withMysql<T>(
  settings: ConnectionSettings,
  fn: (pool: ReturnType<typeof createMysqlPoolFromConfig>) => Promise<T>
): Promise<T> {
  const pool = createMysqlPoolFromConfig(settings.configs.mysql);
  try {
    await ensureRecordsSchema(pool, settings.configs.mysql.database || 'survey_db');
    return await fn(pool);
  } finally {
    await pool.end();
  }
}

async function withLibsql<T>(
  settings: ConnectionSettings,
  fn: (client: ReturnType<typeof openSqliteFile>) => Promise<T>
): Promise<T> {
  const client =
    settings.activeProvider === 'turso'
      ? openTurso(settings.configs.turso)
      : openSqliteFile(settings.configs.sqlite);
  try {
    return await fn(client);
  } finally {
    client.close();
  }
}

async function withPostgres<T>(
  settings: ConnectionSettings,
  fn: (client: PgClient) => Promise<T>
): Promise<T> {
  const cfg = settings.configs.postgresql;
  const client = cfg.url.trim()
    ? new PgClient({ connectionString: cfg.url.trim() })
    : new PgClient({
        host: cfg.host || 'localhost',
        port: Number(cfg.port) || 5432,
        user: cfg.user || 'postgres',
        password: cfg.password || '',
        database: cfg.database || 'survey_db',
        ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined
      });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** Ensure the active provider's schema exists (safe to call before reads/writes). */
export async function ensureActiveStorage(): Promise<void> {
  const settings = activeSettings();
  const key = settingsKey(settings);
  if (storageReadyKey === key) return;

  const result = await initializeProvider(settings);
  if (!result.ok) {
    throw new Error(result.message);
  }

  if (settings.activeProvider === 'mysql') {
    resetMysqlPool();
    resetSchemaCache();
  }

  storageReadyKey = key;
}

/** Call after saving connection settings so the next request re-inits storage. */
export function resetActiveStorageCache(): void {
  storageReadyKey = '';
  resetMysqlPool();
  resetSchemaCache();
}

export async function listCentralRecords(limit = 500): Promise<Record<string, any>[]> {
  const settings = activeSettings();
  await ensureActiveStorage();

  switch (settings.activeProvider) {
    case 'sqlite':
    case 'turso': {
      return withLibsql(settings, async (client) => {
        const result = await client.execute({
          sql: `SELECT *, 'synced' as sync_status FROM survey_records ORDER BY created_at DESC LIMIT ?`,
          args: [limit]
        });
        return result.rows.map((row) => flattenRecordRow(row as Record<string, any>));
      });
    }
    case 'mysql': {
      return withMysql(settings, async (pool) => {
        const [rows] = await pool.query(
          `SELECT *, 'synced' as sync_status FROM survey_records ORDER BY created_at DESC LIMIT ?`,
          [limit]
        );
        return Array.isArray(rows)
          ? (rows as Record<string, any>[]).map((row) => flattenRecordRow(row))
          : [];
      });
    }
    case 'postgresql': {
      return withPostgres(settings, async (client) => {
        const { rows } = await client.query(
          `SELECT *, 'synced' as sync_status FROM survey_records ORDER BY created_at DESC LIMIT $1`,
          [limit]
        );
        return rows.map((row) => flattenRecordRow(row));
      });
    }
    case 'mongodb': {
      const client = new MongoClient(settings.configs.mongodb.uri.trim(), {
        serverSelectionTimeoutMS: 8000
      });
      try {
        await client.connect();
        const dbName = settings.configs.mongodb.database.trim() || 'survey_db';
        const collection = settings.configs.mongodb.collection.trim() || 'survey_records';
        const docs = await client
          .db(dbName)
          .collection(collection)
          .find({})
          .sort({ created_at: -1 })
          .limit(limit)
          .toArray();
        return docs.map((doc) => {
          const { _id, ...rest } = doc as Record<string, any>;
          return flattenRecordRow({ ...rest, sync_status: 'synced' });
        });
      } finally {
        await client.close().catch(() => undefined);
      }
    }
    case 'supabase': {
      const key =
        settings.configs.supabase.serviceRoleKey.trim() ||
        settings.configs.supabase.anonKey.trim();
      const table = settings.configs.supabase.tableName.trim() || 'survey_records';
      const supabase = createSupabaseClient(settings.configs.supabase.url.trim(), key);
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return (data || []).map((row) => flattenRecordRow({ ...row, sync_status: 'synced' }));
    }
    case 'googlesheets':
      throw new Error('Listing Google Sheets records is not supported yet.');
    default:
      throw new Error('Unknown connection provider.');
  }
}

export async function upsertCentralRecord(record: SurveyRecord): Promise<void> {
  const settings = activeSettings();
  await ensureActiveStorage();
  const values = recordUpsertValues(record);

  switch (settings.activeProvider) {
    case 'sqlite':
    case 'turso': {
      await withLibsql(settings, async (client) => {
        await client.execute({ sql: SQLITE_UPSERT_SQL, args: values });
      });
      return;
    }
    case 'mysql': {
      await withMysql(settings, async (pool) => {
        try {
          await pool.execute(UPSERT_RECORD_SQL, values);
        } catch {
          resetSchemaCache();
          await ensureRecordsSchema(pool, settings.configs.mysql.database || 'survey_db');
          await pool.execute(UPSERT_RECORD_SQL, values);
        }
      });
      return;
    }
    case 'postgresql': {
      await withPostgres(settings, async (client) => {
        await client.query(PG_UPSERT_SQL, values);
      });
      return;
    }
    case 'mongodb': {
      const client = new MongoClient(settings.configs.mongodb.uri.trim(), {
        serverSelectionTimeoutMS: 8000
      });
      try {
        await client.connect();
        const dbName = settings.configs.mongodb.database.trim() || 'survey_db';
        const collection = settings.configs.mongodb.collection.trim() || 'survey_records';
        const [recordId, payloadJson, collectionDate] = values;
        const now = new Date().toISOString();
        await client
          .db(dbName)
          .collection(collection)
          .updateOne(
            { record_id: recordId },
            {
              $set: {
                record_id: recordId,
                [FIELDS_PAYLOAD_COLUMN]: JSON.parse(payloadJson),
                collection_date: collectionDate,
                synced_at: now,
                updated_at: now
              },
              $setOnInsert: { created_at: now }
            },
            { upsert: true }
          );
      } finally {
        await client.close().catch(() => undefined);
      }
      return;
    }
    case 'supabase': {
      const key =
        settings.configs.supabase.serviceRoleKey.trim() ||
        settings.configs.supabase.anonKey.trim();
      const table = settings.configs.supabase.tableName.trim() || 'survey_records';
      const supabase = createSupabaseClient(settings.configs.supabase.url.trim(), key);
      const [recordId, payloadJson, collectionDate] = values;
      const now = new Date().toISOString();
      const { error } = await supabase.from(table).upsert({
        record_id: recordId,
        [FIELDS_PAYLOAD_COLUMN]: JSON.parse(payloadJson),
        collection_date: collectionDate,
        synced_at: now,
        updated_at: now
      });
      if (error) throw new Error(error.message);
      return;
    }
    case 'googlesheets':
      throw new Error('Saving to Google Sheets is not supported yet.');
    default:
      throw new Error('Unknown connection provider.');
  }
}

export async function countCentralRecords(): Promise<{ count: number; reachable: boolean }> {
  const settings = activeSettings();
  try {
    await ensureActiveStorage();

    switch (settings.activeProvider) {
      case 'sqlite':
      case 'turso': {
        const count = await withLibsql(settings, async (client) => {
          const result = await client.execute('SELECT COUNT(*) as total FROM survey_records');
          return Number(result.rows[0]?.total ?? 0);
        });
        return { count, reachable: true };
      }
      case 'mysql': {
        const count = await withMysql(settings, async (pool) => {
          const [rows] = await pool.query('SELECT COUNT(*) as total FROM survey_records');
          return Array.isArray(rows) ? Number((rows[0] as any)?.total ?? 0) : 0;
        });
        return { count, reachable: true };
      }
      case 'postgresql': {
        const count = await withPostgres(settings, async (client) => {
          const { rows } = await client.query('SELECT COUNT(*)::int as total FROM survey_records');
          return Number(rows[0]?.total ?? 0);
        });
        return { count, reachable: true };
      }
      case 'mongodb': {
        const client = new MongoClient(settings.configs.mongodb.uri.trim(), {
          serverSelectionTimeoutMS: 8000
        });
        try {
          await client.connect();
          const dbName = settings.configs.mongodb.database.trim() || 'survey_db';
          const collection = settings.configs.mongodb.collection.trim() || 'survey_records';
          const count = await client.db(dbName).collection(collection).countDocuments();
          return { count, reachable: true };
        } finally {
          await client.close().catch(() => undefined);
        }
      }
      case 'supabase': {
        const key =
          settings.configs.supabase.serviceRoleKey.trim() ||
          settings.configs.supabase.anonKey.trim();
        const table = settings.configs.supabase.tableName.trim() || 'survey_records';
        const supabase = createSupabaseClient(settings.configs.supabase.url.trim(), key);
        const { count, error } = await supabase
          .from(table)
          .select('*', { count: 'exact', head: true });
        if (error) throw new Error(error.message);
        return { count: count ?? 0, reachable: true };
      }
      default:
        return { count: 0, reachable: false };
    }
  } catch {
    return { count: 0, reachable: false };
  }
}

export async function clearCentralRecords(): Promise<number> {
  const settings = activeSettings();
  await ensureActiveStorage();

  switch (settings.activeProvider) {
    case 'sqlite':
    case 'turso': {
      return withLibsql(settings, async (client) => {
        const before = await client.execute('SELECT COUNT(*) as total FROM survey_records');
        const count = Number(before.rows[0]?.total ?? 0);
        await client.execute('DELETE FROM survey_records');
        return count;
      });
    }
    case 'mysql': {
      return withMysql(settings, async (pool) => {
        const [rows] = await pool.query('SELECT COUNT(*) as total FROM survey_records');
        const count = Array.isArray(rows) ? Number((rows[0] as any)?.total ?? 0) : 0;
        await pool.query('DELETE FROM survey_records');
        return count;
      });
    }
    case 'postgresql': {
      return withPostgres(settings, async (client) => {
        const before = await client.query('SELECT COUNT(*)::int as total FROM survey_records');
        const count = Number(before.rows[0]?.total ?? 0);
        await client.query('DELETE FROM survey_records');
        return count;
      });
    }
    case 'mongodb': {
      const client = new MongoClient(settings.configs.mongodb.uri.trim(), {
        serverSelectionTimeoutMS: 8000
      });
      try {
        await client.connect();
        const dbName = settings.configs.mongodb.database.trim() || 'survey_db';
        const collection = settings.configs.mongodb.collection.trim() || 'survey_records';
        const col = client.db(dbName).collection(collection);
        const count = await col.countDocuments();
        await col.deleteMany({});
        return count;
      } finally {
        await client.close().catch(() => undefined);
      }
    }
    case 'supabase': {
      const key =
        settings.configs.supabase.serviceRoleKey.trim() ||
        settings.configs.supabase.anonKey.trim();
      const table = settings.configs.supabase.tableName.trim() || 'survey_records';
      const supabase = createSupabaseClient(settings.configs.supabase.url.trim(), key);
      const { count } = await supabase.from(table).select('*', { count: 'exact', head: true });
      const { error } = await supabase.from(table).delete().neq('record_id', '');
      if (error) throw new Error(error.message);
      return count ?? 0;
    }
    default:
      throw new Error('Clear is not supported for this provider.');
  }
}
