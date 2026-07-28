import fs from 'fs';
import path from 'path';
import { ConnectionSettings } from '@/types/connection';
import { createDefaultConnectionSettings } from '@/constants/connection';
import { sanitizeConnectionSettings } from '@/lib/connection';

const DATA_DIR = path.join(process.cwd(), '.data');
const CONNECTION_FILE = path.join(DATA_DIR, 'connection.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readStoredConnection(): ConnectionSettings {
  try {
    if (!fs.existsSync(CONNECTION_FILE)) {
      return createDefaultConnectionSettings();
    }
    const raw = JSON.parse(fs.readFileSync(CONNECTION_FILE, 'utf8'));
    return sanitizeConnectionSettings(raw);
  } catch {
    return createDefaultConnectionSettings();
  }
}

export function writeStoredConnection(settings: ConnectionSettings): ConnectionSettings {
  ensureDataDir();
  const stamped = sanitizeConnectionSettings({
    ...settings,
    updatedAt: new Date().toISOString()
  });
  fs.writeFileSync(CONNECTION_FILE, JSON.stringify(stamped, null, 2), 'utf8');
  return stamped;
}

/**
 * Freeze the active provider. Called the first time a record reaches storage so
 * encoders cannot move to a different backend mid-collection.
 */
export function lockConnection(): ConnectionSettings {
  const current = readStoredConnection();
  if (current.locked) return current;

  return writeStoredConnection({
    ...current,
    locked: true,
    lockedAt: new Date().toISOString()
  });
}

/** Allow provider switching again. Callers must verify no records exist first. */
export function unlockConnection(): ConnectionSettings {
  const current = readStoredConnection();
  return writeStoredConnection({ ...current, locked: false, lockedAt: null });
}
