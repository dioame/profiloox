import {
  ConnectionConfigs,
  ConnectionProvider,
  ConnectionSettings
} from '@/types/connection';

export const CONNECTION_STORAGE_KEY = 'profiloox-connection-settings';

export const PROVIDER_OPTIONS: {
  id: ConnectionProvider;
  name: string;
  blurb: string;
  badge: string;
}[] = [
  {
    id: 'sqlite',
    name: 'SQLite',
    blurb: 'Local file database — good for single-device or embedded installs.',
    badge: 'Local'
  },
  {
    id: 'mysql',
    name: 'MySQL',
    blurb: 'Classic relational store. Works with Hostinger, Railway, Aiven, and more.',
    badge: 'SQL'
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    blurb: 'Production-grade SQL used by many cloud platforms.',
    badge: 'SQL'
  },
  {
    id: 'turso',
    name: 'Turso DB',
    blurb: 'Edge SQLite over HTTP — fast sync for distributed teams.',
    badge: 'Edge'
  },
  {
    id: 'supabase',
    name: 'Supabase',
    blurb: 'Postgres backend with API keys — connect by project URL.',
    badge: 'Cloud'
  },
  {
    id: 'mongodb',
    name: 'NoSQL (MongoDB)',
    blurb: 'Document store for flexible JSON-like survey payloads.',
    badge: 'NoSQL'
  },
  {
    id: 'googlesheets',
    name: 'Google Sheets',
    blurb: 'Sync rows into a spreadsheet for light reporting workflows.',
    badge: 'Sheets'
  }
];

export function createDefaultConfigs(): ConnectionConfigs {
  return {
    sqlite: {
      filePath: './data/profiloox.sqlite'
    },
    mysql: {
      host: 'localhost',
      port: '3306',
      user: 'root',
      password: '',
      database: 'survey_db',
      ssl: false,
      url: ''
    },
    postgresql: {
      host: 'localhost',
      port: '5432',
      user: 'postgres',
      password: '',
      database: 'survey_db',
      ssl: false,
      url: ''
    },
    turso: {
      url: '',
      authToken: ''
    },
    supabase: {
      url: '',
      anonKey: '',
      serviceRoleKey: '',
      tableName: 'survey_records'
    },
    mongodb: {
      uri: '',
      database: 'survey_db',
      collection: 'survey_records'
    },
    googlesheets: {
      spreadsheetId: '',
      sheetName: 'Records',
      apiKey: '',
      serviceAccountEmail: '',
      privateKey: ''
    }
  };
}

export function createDefaultConnectionSettings(): ConnectionSettings {
  return {
    activeProvider: 'mysql',
    configs: createDefaultConfigs(),
    updatedAt: new Date().toISOString(),
    locked: false,
    lockedAt: null
  };
}
