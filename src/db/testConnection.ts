import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { Client as PgClient } from 'pg';
import { createClient as createLibsqlClient } from '@libsql/client';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { MongoClient } from 'mongodb';
import {
  ConnectionConfigs,
  ConnectionProvider,
  ConnectionSettings,
  ConnectionTestResult
} from '@/types/connection';
import { isMaskedSecret } from '@/lib/connection';
import { readStoredConnection } from '@/db/connectionStore';

function mergeSecrets(
  provider: ConnectionProvider,
  incoming: ConnectionConfigs,
  stored: ConnectionSettings
): ConnectionConfigs {
  const merged = structuredClone(incoming);
  const prev = stored.configs;

  if (provider === 'mysql') {
    if (isMaskedSecret(merged.mysql.password)) merged.mysql.password = prev.mysql.password;
    if (isMaskedSecret(merged.mysql.url)) merged.mysql.url = prev.mysql.url;
  }
  if (provider === 'postgresql') {
    if (isMaskedSecret(merged.postgresql.password)) {
      merged.postgresql.password = prev.postgresql.password;
    }
    if (isMaskedSecret(merged.postgresql.url)) merged.postgresql.url = prev.postgresql.url;
  }
  if (provider === 'turso' && isMaskedSecret(merged.turso.authToken)) {
    merged.turso.authToken = prev.turso.authToken;
  }
  if (provider === 'supabase') {
    if (isMaskedSecret(merged.supabase.anonKey)) merged.supabase.anonKey = prev.supabase.anonKey;
    if (isMaskedSecret(merged.supabase.serviceRoleKey)) {
      merged.supabase.serviceRoleKey = prev.supabase.serviceRoleKey;
    }
  }
  if (provider === 'mongodb' && isMaskedSecret(merged.mongodb.uri)) {
    merged.mongodb.uri = prev.mongodb.uri;
  }
  if (provider === 'googlesheets') {
    if (isMaskedSecret(merged.googlesheets.apiKey)) {
      merged.googlesheets.apiKey = prev.googlesheets.apiKey;
    }
    if (isMaskedSecret(merged.googlesheets.privateKey)) {
      merged.googlesheets.privateKey = prev.googlesheets.privateKey;
    }
  }

  return merged;
}

async function testSqlite(filePath: string): Promise<ConnectionTestResult> {
  const resolved = path.isAbsolute(filePath)
    ? filePath
    : path.join(process.cwd(), filePath);
  const fileUrl = `file:${resolved.replace(/\\/g, '/')}`;

  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const client = createLibsqlClient({ url: fileUrl });
  try {
    await client.execute('SELECT 1 as ok');
    await client.execute(`
      CREATE TABLE IF NOT EXISTS survey_records (
        record_id TEXT NOT NULL PRIMARY KEY,
        fields_payload TEXT NULL,
        collection_date TEXT NULL,
        synced_at TEXT DEFAULT (datetime('now')),
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )
    `);
    return {
      ok: true,
      provider: 'sqlite',
      message: `Connected to SQLite at ${resolved}`,
      details: 'Local file is writable and survey_records is ready.'
    };
  } finally {
    client.close();
  }
}

async function testMysql(config: ConnectionConfigs['mysql']): Promise<ConnectionTestResult> {
  const pool = config.url.trim()
    ? mysql.createPool(config.url.trim())
    : mysql.createPool({
        host: config.host || 'localhost',
        port: Number(config.port) || 3306,
        user: config.user || 'root',
        password: config.password || '',
        database: config.database || undefined,
        ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
        connectTimeout: 8000
      });

  try {
    await pool.query('SELECT 1 as ok');
    return {
      ok: true,
      provider: 'mysql',
      message: 'Connected to MySQL successfully.',
      details: config.url.trim()
        ? 'Used connection URL.'
        : `Host ${config.host}:${config.port || 3306}`
    };
  } finally {
    await pool.end();
  }
}

async function testPostgres(
  config: ConnectionConfigs['postgresql']
): Promise<ConnectionTestResult> {
  const client = config.url.trim()
    ? new PgClient({ connectionString: config.url.trim(), connectionTimeoutMillis: 8000 })
    : new PgClient({
        host: config.host || 'localhost',
        port: Number(config.port) || 5432,
        user: config.user || 'postgres',
        password: config.password || '',
        database: config.database || 'postgres',
        ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 8000
      });

  try {
    await client.connect();
    await client.query('SELECT 1 as ok');
    return {
      ok: true,
      provider: 'postgresql',
      message: 'Connected to PostgreSQL successfully.',
      details: config.url.trim()
        ? 'Used connection URL.'
        : `Host ${config.host}:${config.port || 5432}`
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function testTurso(config: ConnectionConfigs['turso']): Promise<ConnectionTestResult> {
  if (!config.url.trim()) {
    return { ok: false, provider: 'turso', message: 'Turso database URL is required.' };
  }
  if (!config.authToken.trim()) {
    return { ok: false, provider: 'turso', message: 'Turso auth token is required.' };
  }

  const client = createLibsqlClient({
    url: config.url.trim(),
    authToken: config.authToken.trim()
  });

  try {
    await client.execute('SELECT 1 as ok');
    return {
      ok: true,
      provider: 'turso',
      message: 'Connected to Turso successfully.',
      details: config.url.trim()
    };
  } finally {
    client.close();
  }
}

async function testSupabase(
  config: ConnectionConfigs['supabase']
): Promise<ConnectionTestResult> {
  if (!config.url.trim()) {
    return { ok: false, provider: 'supabase', message: 'Supabase project URL is required.' };
  }
  const key = config.serviceRoleKey.trim() || config.anonKey.trim();
  if (!key) {
    return {
      ok: false,
      provider: 'supabase',
      message: 'Provide an anon key or service role key.'
    };
  }

  const supabase = createSupabaseClient(config.url.trim(), key);
  const table = config.tableName.trim() || 'survey_records';
  const { error } = await supabase.from(table).select('*').limit(1);

  if (error && /relation|does not exist|Could not find|PGRST/i.test(error.message)) {
    return {
      ok: true,
      provider: 'supabase',
      message: 'Connected to Supabase. Table may still need to be created.',
      details: error.message
    };
  }

  if (error) {
    return { ok: false, provider: 'supabase', message: error.message };
  }

  return {
    ok: true,
    provider: 'supabase',
    message: 'Connected to Supabase successfully.',
    details: `Checked table "${table}".`
  };
}

async function testMongo(config: ConnectionConfigs['mongodb']): Promise<ConnectionTestResult> {
  if (!config.uri.trim()) {
    return { ok: false, provider: 'mongodb', message: 'MongoDB connection URI is required.' };
  }

  const client = new MongoClient(config.uri.trim(), { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const dbName = config.database.trim() || 'survey_db';
    const collection = config.collection.trim() || 'survey_records';
    await client.db(dbName).command({ ping: 1 });
    await client.db(dbName).collection(collection).find({}).limit(1).toArray();
    return {
      ok: true,
      provider: 'mongodb',
      message: 'Connected to MongoDB successfully.',
      details: `Database "${dbName}", collection "${collection}".`
    };
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function testGoogleSheets(
  config: ConnectionConfigs['googlesheets']
): Promise<ConnectionTestResult> {
  const spreadsheetId = config.spreadsheetId.trim();
  if (!spreadsheetId) {
    return {
      ok: false,
      provider: 'googlesheets',
      message: 'Google Spreadsheet ID is required.'
    };
  }

  const sheetName = encodeURIComponent(config.sheetName.trim() || 'Records');

  if (config.apiKey.trim()) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?key=${encodeURIComponent(
      config.apiKey.trim()
    )}&fields=properties.title,sheets.properties.title`;
    const res = await fetch(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        provider: 'googlesheets',
        message: data?.error?.message || `Google Sheets API returned ${res.status}.`
      };
    }
    return {
      ok: true,
      provider: 'googlesheets',
      message: `Connected to Google Sheet "${data?.properties?.title || spreadsheetId}".`,
      details: `Target tab: ${config.sheetName || 'Records'}`
    };
  }

  if (config.serviceAccountEmail.trim() && config.privateKey.trim()) {
    // Validate credentials shape; full JWT auth can be added later for writes.
    if (!config.privateKey.includes('BEGIN') || !config.serviceAccountEmail.includes('@')) {
      return {
        ok: false,
        provider: 'googlesheets',
        message: 'Service account email or private key looks invalid.'
      };
    }
    return {
      ok: true,
      provider: 'googlesheets',
      message: 'Service account credentials look valid.',
      details: `Spreadsheet ${spreadsheetId}, sheet ${decodeURIComponent(sheetName)}. Use API key for a live metadata check, or keep the service account for write access.`
    };
  }

  return {
    ok: false,
    provider: 'googlesheets',
    message: 'Provide an API key, or a service account email + private key.'
  };
}

export async function testConnection(
  provider: ConnectionProvider,
  configs: ConnectionConfigs
): Promise<ConnectionTestResult> {
  const stored = readStoredConnection();
  const resolved = mergeSecrets(provider, configs, stored);

  try {
    switch (provider) {
      case 'sqlite':
        return await testSqlite(resolved.sqlite.filePath);
      case 'mysql':
        return await testMysql(resolved.mysql);
      case 'postgresql':
        return await testPostgres(resolved.postgresql);
      case 'turso':
        return await testTurso(resolved.turso);
      case 'supabase':
        return await testSupabase(resolved.supabase);
      case 'mongodb':
        return await testMongo(resolved.mongodb);
      case 'googlesheets':
        return await testGoogleSheets(resolved.googlesheets);
      default:
        return { ok: false, provider, message: 'Unknown connection provider.' };
    }
  } catch (error: any) {
    return {
      ok: false,
      provider,
      message: error?.message || 'Connection failed.',
      details: error?.code ? `Code: ${error.code}` : undefined
    };
  }
}

export function mergeConnectionForSave(
  incoming: ConnectionSettings,
  stored: ConnectionSettings
): ConnectionSettings {
  let configs = structuredClone(incoming.configs);
  for (const provider of Object.keys(incoming.configs) as ConnectionProvider[]) {
    configs = mergeSecrets(provider, configs, stored);
  }

  return {
    activeProvider: incoming.activeProvider,
    configs,
    updatedAt: new Date().toISOString(),
    locked: stored.locked,
    lockedAt: stored.lockedAt
  };
}
