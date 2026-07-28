import {
  ConnectionConfigs,
  ConnectionProvider,
  ConnectionSettings
} from '@/types/connection';
import {
  CONNECTION_STORAGE_KEY,
  createDefaultConnectionSettings,
  createDefaultConfigs
} from '@/constants/connection';

function isProvider(value: unknown): value is ConnectionProvider {
  return (
    value === 'sqlite' ||
    value === 'mysql' ||
    value === 'postgresql' ||
    value === 'turso' ||
    value === 'supabase' ||
    value === 'mongodb' ||
    value === 'googlesheets'
  );
}

export function sanitizeConnectionSettings(input: unknown): ConnectionSettings {
  const defaults = createDefaultConnectionSettings();
  if (!input || typeof input !== 'object') return defaults;

  const raw = input as Partial<ConnectionSettings>;
  const configs = createDefaultConfigs();
  const incoming = (raw.configs || {}) as Partial<ConnectionConfigs>;

  for (const key of Object.keys(configs) as (keyof ConnectionConfigs)[]) {
    const next = incoming[key];
    if (next && typeof next === 'object') {
      Object.assign(configs[key], next);
    }
  }

  return {
    activeProvider: isProvider(raw.activeProvider) ? raw.activeProvider : defaults.activeProvider,
    configs,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    locked: raw.locked === true,
    lockedAt: typeof raw.lockedAt === 'string' ? raw.lockedAt : null
  };
}

export function loadConnectionSettings(): ConnectionSettings {
  if (typeof window === 'undefined') return createDefaultConnectionSettings();
  try {
    const raw = localStorage.getItem(CONNECTION_STORAGE_KEY);
    if (!raw) return createDefaultConnectionSettings();
    return sanitizeConnectionSettings(JSON.parse(raw));
  } catch {
    return createDefaultConnectionSettings();
  }
}

export function saveConnectionSettingsLocal(settings: ConnectionSettings): ConnectionSettings {
  const stamped: ConnectionSettings = {
    ...sanitizeConnectionSettings(settings),
    updatedAt: new Date().toISOString()
  };
  if (typeof window !== 'undefined') {
    localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(stamped));
  }
  return stamped;
}

/** Hide secret values when echoing settings back to the browser. */
export function maskConnectionSettings(settings: ConnectionSettings): ConnectionSettings {
  const configs = structuredClone(settings.configs);
  configs.mysql.password = configs.mysql.password ? '••••••••' : '';
  configs.postgresql.password = configs.postgresql.password ? '••••••••' : '';
  configs.turso.authToken = configs.turso.authToken ? '••••••••' : '';
  configs.supabase.anonKey = configs.supabase.anonKey ? '••••••••' : '';
  configs.supabase.serviceRoleKey = configs.supabase.serviceRoleKey ? '••••••••' : '';
  configs.mongodb.uri = configs.mongodb.uri ? maskUri(configs.mongodb.uri) : '';
  configs.googlesheets.apiKey = configs.googlesheets.apiKey ? '••••••••' : '';
  configs.googlesheets.privateKey = configs.googlesheets.privateKey ? '••••••••' : '';
  if (configs.mysql.url) configs.mysql.url = maskUri(configs.mysql.url);
  if (configs.postgresql.url) configs.postgresql.url = maskUri(configs.postgresql.url);

  return { ...settings, configs };
}

function maskUri(uri: string): string {
  try {
    const parsed = new URL(uri);
    if (parsed.password) parsed.password = '••••••••';
    return parsed.toString();
  } catch {
    return '••••••••';
  }
}

export function isMaskedSecret(value: string): boolean {
  return value.includes('••••');
}
