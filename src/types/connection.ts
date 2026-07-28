export type ConnectionProvider =
  | 'sqlite'
  | 'mysql'
  | 'postgresql'
  | 'turso'
  | 'supabase'
  | 'mongodb'
  | 'googlesheets';

export interface SqliteConfig {
  filePath: string;
}

export interface MysqlConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  ssl: boolean;
  url: string;
}

export interface PostgresqlConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  ssl: boolean;
  url: string;
}

export interface TursoConfig {
  url: string;
  authToken: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  tableName: string;
}

export interface MongodbConfig {
  uri: string;
  database: string;
  collection: string;
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  sheetName: string;
  apiKey: string;
  serviceAccountEmail: string;
  privateKey: string;
}

export interface ConnectionConfigs {
  sqlite: SqliteConfig;
  mysql: MysqlConfig;
  postgresql: PostgresqlConfig;
  turso: TursoConfig;
  supabase: SupabaseConfig;
  mongodb: MongodbConfig;
  googlesheets: GoogleSheetsConfig;
}

export interface ConnectionSettings {
  activeProvider: ConnectionProvider;
  configs: ConnectionConfigs;
  updatedAt: string;
  /** True once encoding has started — the provider can no longer be switched. */
  locked: boolean;
  lockedAt: string | null;
}

export interface ConnectionTestResult {
  ok: boolean;
  provider: ConnectionProvider;
  message: string;
  details?: string;
}
