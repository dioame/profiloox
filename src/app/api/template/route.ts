import { NextRequest, NextResponse } from 'next/server';
import { getMySQLPool } from '@/db/mysql';
import { ensureRecordsSchema } from '@/db/ensureSchema';
import { sanitizeTemplate } from '@/lib/template';

async function ensureTemplateTable() {
  const pool = getMySQLPool();
  await ensureRecordsSchema(pool);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`form_templates\` (
      \`code\` VARCHAR(16) NOT NULL PRIMARY KEY,
      \`payload\` JSON NOT NULL,
      \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

function makeCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

/** Publish the current form template and return a short code for mobile links. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const template = sanitizeTemplate(body);
    await ensureTemplateTable();

    const pool = getMySQLPool();
    let code = makeCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await pool.execute(
          `INSERT INTO form_templates (code, payload) VALUES (?, ?)`,
          [code, JSON.stringify(template)]
        );
        break;
      } catch {
        code = makeCode();
        if (attempt === 4) throw new Error('Could not create a unique link code.');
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

    await ensureTemplateTable();
    const pool = getMySQLPool();
    const [rows] = await pool.query(`SELECT payload FROM form_templates WHERE code = ? LIMIT 1`, [code]);
    const row = Array.isArray(rows) ? (rows as any[])[0] : null;

    if (!row) {
      return NextResponse.json({ success: false, error: 'This mobile link was not found.' }, { status: 404 });
    }

    const raw = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    return NextResponse.json({ success: true, template: sanitizeTemplate(raw) });
  } catch (error: any) {
    console.error('Loading form template failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Could not load the form template.' },
      { status: 500 }
    );
  }
}
