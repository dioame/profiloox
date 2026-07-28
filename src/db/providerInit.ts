import { Client as PgClient } from 'pg';
import { MongoClient } from 'mongodb';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import {
  ConnectionConfigs,
  ConnectionProvider,
  ConnectionSettings
} from '@/types/connection';
import { ensureRecordsSchema, resetSchemaCache } from '@/db/ensureSchema';
import { createMysqlPoolFromConfig } from '@/db/mysql';
import { openSqliteFile, openTurso, resolveSqlitePath } from '@/db/sqlite';
import { FIELDS_PAYLOAD_COLUMN } from '@/db/recordMapping';

export interface ProviderInitResult {
  ok: boolean;
  provider: ConnectionProvider;
  message: string;
  details?: string;
}

const SQLITE_SURVEY_DDL = `
  CREATE TABLE IF NOT EXISTS survey_records (
    record_id TEXT NOT NULL PRIMARY KEY,
    ${FIELDS_PAYLOAD_COLUMN} TEXT NULL,
    collection_date TEXT NULL,
    synced_at TEXT DEFAULT (datetime('now')),
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )
`;

const SQLITE_TEMPLATE_DDL = `
  CREATE TABLE IF NOT EXISTS form_templates (
    code TEXT NOT NULL PRIMARY KEY,
    payload TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )
`;

const PG_SURVEY_DDL = `
  CREATE TABLE IF NOT EXISTS survey_records (
    record_id VARCHAR(64) NOT NULL PRIMARY KEY,
    ${FIELDS_PAYLOAD_COLUMN} JSONB NULL,
    collection_date DATE NULL,
    synced_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )
`;

async function initSqlite(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  const resolved = resolveSqlitePath(configs.sqlite.filePath);
  const client = openSqliteFile(configs.sqlite);
  try {
    await client.execute(SQLITE_SURVEY_DDL);
    await client.execute(
      'CREATE INDEX IF NOT EXISTS idx_collection_date ON survey_records(collection_date)'
    );
    await client.execute(
      'CREATE INDEX IF NOT EXISTS idx_created_at ON survey_records(created_at)'
    );
    await client.execute(SQLITE_TEMPLATE_DDL);
    return {
      ok: true,
      provider: 'sqlite',
      message: `SQLite database ready at ${resolved}`,
      details: 'Created survey_records and form_templates tables.'
    };
  } finally {
    client.close();
  }
}

async function initMysql(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  resetSchemaCache();
  const pool = createMysqlPoolFromConfig(configs.mysql);
  try {
    await ensureRecordsSchema(pool, configs.mysql.database || 'survey_db');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`form_templates\` (
        \`code\` VARCHAR(16) NOT NULL PRIMARY KEY,
        \`payload\` JSON NOT NULL,
        \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    return {
      ok: true,
      provider: 'mysql',
      message: 'MySQL storage is ready.',
      details: `Database "${configs.mysql.database || 'survey_db'}" with survey_records.`
    };
  } finally {
    await pool.end();
  }
}

async function initPostgres(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  const cfg = configs.postgresql;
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

  try {
    await client.connect();
    await client.query(PG_SURVEY_DDL);
    await client.query(
      'CREATE INDEX IF NOT EXISTS idx_collection_date ON survey_records(collection_date)'
    );
    await client.query(
      'CREATE INDEX IF NOT EXISTS idx_created_at ON survey_records(created_at)'
    );
    await client.query(`
      CREATE TABLE IF NOT EXISTS form_templates (
        code VARCHAR(16) NOT NULL PRIMARY KEY,
        payload JSONB NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    return {
      ok: true,
      provider: 'postgresql',
      message: 'PostgreSQL storage is ready.',
      details: `Database "${cfg.database || 'survey_db'}" with survey_records.`
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function initTurso(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  if (!configs.turso.url.trim()) {
    return { ok: false, provider: 'turso', message: 'Turso database URL is required.' };
  }
  const client = openTurso(configs.turso);
  try {
    await client.execute(SQLITE_SURVEY_DDL);
    await client.execute(
      'CREATE INDEX IF NOT EXISTS idx_collection_date ON survey_records(collection_date)'
    );
    await client.execute(
      'CREATE INDEX IF NOT EXISTS idx_created_at ON survey_records(created_at)'
    );
    await client.execute(SQLITE_TEMPLATE_DDL);
    return {
      ok: true,
      provider: 'turso',
      message: 'Turso storage is ready.',
      details: 'Created survey_records and form_templates tables.'
    };
  } finally {
    client.close();
  }
}

async function initSupabase(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  if (!configs.supabase.url.trim()) {
    return { ok: false, provider: 'supabase', message: 'Supabase project URL is required.' };
  }
  const key = configs.supabase.serviceRoleKey.trim() || configs.supabase.anonKey.trim();
  if (!key) {
    return {
      ok: false,
      provider: 'supabase',
      message: 'Provide an anon key or service role key.'
    };
  }

  const table = configs.supabase.tableName.trim() || 'survey_records';
  const supabase = createSupabaseClient(configs.supabase.url.trim(), key);
  const { error } = await supabase.from(table).select('record_id').limit(1);

  if (error && /relation|does not exist|Could not find|PGRST/i.test(error.message)) {
    return {
      ok: true,
      provider: 'supabase',
      message: 'Connected to Supabase. Create the survey_records table in the SQL editor if it is missing.',
      details: error.message
    };
  }

  if (error) {
    return { ok: false, provider: 'supabase', message: error.message };
  }

  return {
    ok: true,
    provider: 'supabase',
    message: `Supabase storage is ready (table "${table}").`,
    details: 'Table is reachable.'
  };
}

async function initMongo(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  if (!configs.mongodb.uri.trim()) {
    return { ok: false, provider: 'mongodb', message: 'MongoDB connection URI is required.' };
  }

  const client = new MongoClient(configs.mongodb.uri.trim(), {
    serverSelectionTimeoutMS: 8000
  });

  try {
    await client.connect();
    const dbName = configs.mongodb.database.trim() || 'survey_db';
    const collection = configs.mongodb.collection.trim() || 'survey_records';
    const col = client.db(dbName).collection(collection);
    await col.createIndex({ record_id: 1 }, { unique: true });
    return {
      ok: true,
      provider: 'mongodb',
      message: 'MongoDB storage is ready.',
      details: `Database "${dbName}", collection "${collection}".`
    };
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function initGoogleSheets(configs: ConnectionConfigs): Promise<ProviderInitResult> {
  const spreadsheetId = configs.googlesheets.spreadsheetId.trim();
  if (!spreadsheetId) {
    return {
      ok: false,
      provider: 'googlesheets',
      message: 'Google Spreadsheet ID is required.'
    };
  }

  return {
    ok: true,
    provider: 'googlesheets',
    message: 'Google Sheets connection saved.',
    details: `Spreadsheet ${spreadsheetId}. Rows are written when records sync.`
  };
}

/**
 * Create / prepare storage for the active provider after saving connection settings.
 * Example: SQLite creates the file under data/ and the survey_records table.
 */
export async function initializeProvider(
  settings: ConnectionSettings
): Promise<ProviderInitResult> {
  const { activeProvider: provider, configs } = settings;

  try {
    switch (provider) {
      case 'sqlite':
        return await initSqlite(configs);
      case 'mysql':
        return await initMysql(configs);
      case 'postgresql':
        return await initPostgres(configs);
      case 'turso':
        return await initTurso(configs);
      case 'supabase':
        return await initSupabase(configs);
      case 'mongodb':
        return await initMongo(configs);
      case 'googlesheets':
        return await initGoogleSheets(configs);
      default:
        return { ok: false, provider, message: 'Unknown connection provider.' };
    }
  } catch (error: any) {
    return {
      ok: false,
      provider,
      message: error?.message || 'Could not initialize storage.',
      details: error?.code ? `Code: ${error.code}` : undefined
    };
  }
}
