import mysql from 'mysql2/promise';

let pool: mysql.Pool | null = null;

export function getMySQLPool(): mysql.Pool {
  if (pool) return pool;

  const dbUrl = process.env.DATABASE_URL;

  if (dbUrl) {
    pool = mysql.createPool(dbUrl);
  } else {
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST || 'localhost',
      port: Number(process.env.MYSQL_PORT) || 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE || 'survey_db',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined
    });
  }

  return pool;
}

export async function checkMySQLConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    const dbPool = getMySQLPool();
    await dbPool.query('SELECT 1 as test');
    return { ok: true, message: 'Connected to the central office.' };
  } catch (error: any) {
    console.error('Reaching the central office failed:', error);
    return {
      ok: false,
      message: error?.message || 'The central office could not be reached. Please check the connection settings.'
    };
  }
}
