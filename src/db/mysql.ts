import mysql from 'mysql2/promise';
import type { MysqlConfig } from '@/types/connection';
import { readStoredConnection } from '@/db/connectionStore';

let pool: mysql.Pool | null = null;
let poolKey = '';

function poolKeyFromConfig(config: MysqlConfig): string {
  if (config.url.trim()) return `url:${config.url.trim()}`;
  return [
    config.host || 'localhost',
    config.port || '3306',
    config.user || 'root',
    config.database || 'survey_db',
    config.ssl ? 'ssl' : 'nossl',
    config.password || ''
  ].join('|');
}

function configFromEnv(): MysqlConfig {
  return {
    host: process.env.MYSQL_HOST || 'localhost',
    port: process.env.MYSQL_PORT || '3306',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'survey_db',
    ssl: process.env.MYSQL_SSL === 'true',
    url: process.env.DATABASE_URL || ''
  };
}

/** Build a one-off pool from explicit MySQL settings (caller must end it). */
export function createMysqlPoolFromConfig(config: MysqlConfig): mysql.Pool {
  if (config.url.trim()) {
    return mysql.createPool(config.url.trim());
  }

  return mysql.createPool({
    host: config.host || 'localhost',
    port: Number(config.port) || 3306,
    user: config.user || 'root',
    password: config.password || '',
    database: config.database || 'survey_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ssl: config.ssl ? { rejectUnauthorized: false } : undefined
  });
}

/**
 * Shared pool for the active MySQL connection.
 * Prefers Settings → Connection when MySQL is active; falls back to .env.
 */
export function getMySQLPool(): mysql.Pool {
  const settings = readStoredConnection();
  const config =
    settings.activeProvider === 'mysql' ? settings.configs.mysql : configFromEnv();
  const key = poolKeyFromConfig(config);

  if (pool && poolKey === key) return pool;

  if (pool) {
    void pool.end().catch(() => undefined);
    pool = null;
  }

  pool = createMysqlPoolFromConfig(config);
  poolKey = key;
  return pool;
}

/** Drop the cached pool so the next call picks up new credentials. */
export function resetMysqlPool(): void {
  if (pool) {
    void pool.end().catch(() => undefined);
    pool = null;
  }
  poolKey = '';
}

export async function checkMySQLConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    const dbPool = getMySQLPool();
    await dbPool.query('SELECT 1 as test');
    return { ok: true, message: 'Connected to the cloud server.' };
  } catch (error: any) {
    console.error('Reaching the cloud server failed:', error);
    return {
      ok: false,
      message:
        error?.message ||
        'The cloud server could not be reached. Please check the connection settings.'
    };
  }
}
