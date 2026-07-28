import fs from 'fs';
import path from 'path';
import { createClient, Client } from '@libsql/client';
import { readStoredConnection } from '@/db/connectionStore';
import type { SqliteConfig, TursoConfig } from '@/types/connection';

export function resolveSqlitePath(filePath: string): string {
  const trimmed = (filePath || './data/profiloox.sqlite').trim();
  return path.isAbsolute(trimmed) ? trimmed : path.join(process.cwd(), trimmed);
}

export function ensureSqliteFileReady(filePath: string): string {
  const resolved = resolveSqlitePath(filePath);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return resolved;
}

export function openSqliteFile(config: SqliteConfig): Client {
  const resolved = ensureSqliteFileReady(config.filePath);
  const fileUrl = `file:${resolved.replace(/\\/g, '/')}`;
  return createClient({ url: fileUrl });
}

export function openTurso(config: TursoConfig): Client {
  return createClient({
    url: config.url.trim(),
    authToken: config.authToken.trim() || undefined
  });
}

/** Open the active SQLite file from connection settings. */
export function getSqliteClient(): Client {
  const settings = readStoredConnection();
  return openSqliteFile(settings.configs.sqlite);
}
