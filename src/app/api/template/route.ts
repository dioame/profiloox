import { NextRequest, NextResponse } from 'next/server';
import { Client as PgClient } from 'pg';
import { readStoredConnection } from '@/db/connectionStore';
import { createMysqlPoolFromConfig } from '@/db/mysql';
import { ensureRecordsSchema } from '@/db/ensureSchema';
import { openSqliteFile, openTurso } from '@/db/sqlite';
import { ensureActiveStorage } from '@/db/recordStore';
import { sanitizeTemplate } from '@/lib/template';
import type { ConnectionSettings } from '@/types/connection';
import type { SurveyTemplate } from '@/types';

function makeCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

async function insertTemplate(
  settings: ConnectionSettings,
  code: string,
  template: SurveyTemplate
): Promise<void> {
  const payload = JSON.stringify(template);

  switch (settings.activeProvider) {
    case 'sqlite':
    case 'turso': {
      const client =
        settings.activeProvider === 'turso'
          ? openTurso(settings.configs.turso)
          : openSqliteFile(settings.configs.sqlite);
      try {
        await client.execute({
          sql: `INSERT INTO form_templates (code, payload) VALUES (?, ?)`,
          args: [code, payload]
        });
      } finally {
        client.close();
      }
      return;
    }
    case 'mysql': {
      const pool = createMysqlPoolFromConfig(settings.configs.mysql);
      try {
        await ensureRecordsSchema(pool, settings.configs.mysql.database || 'survey_db');
        await pool.execute(`INSERT INTO form_templates (code, payload) VALUES (?, ?)`, [
          code,
          payload
        ]);
      } finally {
        await pool.end();
      }
      return;
    }
    case 'postgresql': {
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
        await client.query(`INSERT INTO form_templates (code, payload) VALUES ($1, $2::jsonb)`, [
          code,
          payload
        ]);
      } finally {
        await client.end().catch(() => undefined);
      }
      return;
    }
    default:
      throw new Error(
        `Publishing mobile links is not supported for ${settings.activeProvider} yet. Use SQLite, MySQL, PostgreSQL, or Turso.`
      );
  }
}

async function loadTemplatePayload(
  settings: ConnectionSettings,
  code: string
): Promise<unknown | null> {
  switch (settings.activeProvider) {
    case 'sqlite':
    case 'turso': {
      const client =
        settings.activeProvider === 'turso'
          ? openTurso(settings.configs.turso)
          : openSqliteFile(settings.configs.sqlite);
      try {
        const result = await client.execute({
          sql: `SELECT payload FROM form_templates WHERE code = ? LIMIT 1`,
          args: [code]
        });
        const row = result.rows[0] as { payload?: unknown } | undefined;
        return row?.payload ?? null;
      } finally {
        client.close();
      }
    }
    case 'mysql': {
      const pool = createMysqlPoolFromConfig(settings.configs.mysql);
      try {
        await ensureRecordsSchema(pool, settings.configs.mysql.database || 'survey_db');
        const [rows] = await pool.query(
          `SELECT payload FROM form_templates WHERE code = ? LIMIT 1`,
          [code]
        );
        const row = Array.isArray(rows) ? (rows as any[])[0] : null;
        return row?.payload ?? null;
      } finally {
        await pool.end();
      }
    }
    case 'postgresql': {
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
        const { rows } = await client.query(
          `SELECT payload FROM form_templates WHERE code = $1 LIMIT 1`,
          [code]
        );
        return rows[0]?.payload ?? null;
      } finally {
        await client.end().catch(() => undefined);
      }
    }
    default:
      throw new Error(
        `Loading mobile links is not supported for ${settings.activeProvider} yet.`
      );
  }
}

/** Publish the current form template and return a short code for mobile links. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const template = sanitizeTemplate(body);
    await ensureActiveStorage();
    const settings = readStoredConnection();

    let code = makeCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await insertTemplate(settings, code, template);
        break;
      } catch (err: any) {
        const duplicate =
          /unique|duplicate|PRIMARY/i.test(String(err?.message || '')) ||
          err?.code === 'ER_DUP_ENTRY';
        if (!duplicate || attempt === 4) {
          if (attempt === 4 && duplicate) {
            throw new Error('Could not create a unique link code.');
          }
          throw err;
        }
        code = makeCode();
      }
    }

    return NextResponse.json({
      success: true,
      code,
      path: `/m/survey?t=${code}`
    });
  } catch (error: any) {
    console.error('Publishing form template failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not create the mobile link.' },
      { status: 500 }
    );
  }
}

/** Load a published form template by code. */
export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code')?.trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ success: false, error: 'Missing template code.' }, { status: 400 });
    }

    await ensureActiveStorage();
    const settings = readStoredConnection();
    const rawPayload = await loadTemplatePayload(settings, code);

    if (rawPayload == null) {
      return NextResponse.json(
        { success: false, error: 'This mobile link was not found.' },
        { status: 404 }
      );
    }

    const raw = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
    return NextResponse.json({ success: true, template: sanitizeTemplate(raw) });
  } catch (error: any) {
    console.error('Loading form template failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not load the form template.' },
      { status: 500 }
    );
  }
}
