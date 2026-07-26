const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// Simple .env parser to avoid extra runtime dependencies
function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
        const [key, ...values] = trimmed.split('=');
        const val = values.join('=').trim().replace(/^["']|["']$/g, '');
        if (key && !process.env[key.trim()]) {
          process.env[key.trim()] = val;
        }
      }
    });
  }
}

async function runMigration() {
  loadEnv();

  console.log('🔄 Starting MySQL Database Migration...');

  const dbUrl = process.env.DATABASE_URL;
  const dbName = process.env.MYSQL_DATABASE || 'survey_db';

  try {
    let connection;
    if (dbUrl) {
      connection = await mysql.createConnection({
        uri: dbUrl,
        multipleStatements: true
      });
      console.log('📡 Using DATABASE_URL connection string.');
    } else {
      const host = process.env.MYSQL_HOST || 'localhost';
      const port = Number(process.env.MYSQL_PORT) || 3306;
      const user = process.env.MYSQL_USER || 'root';
      const password = process.env.MYSQL_PASSWORD || '';
      const ssl = process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

      console.log(`📡 Connecting to MySQL server: ${host}:${port} as user '${user}'...`);
      
      // Connect without specifying database first to create it if it doesn't exist
      connection = await mysql.createConnection({
        host,
        port,
        user,
        password,
        ssl,
        multipleStatements: true
      });
    }

    console.log('✅ Connected to MySQL Server!');

    // Create database if not exists
    console.log(`📦 Checking database '${dbName}'...`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await connection.query(`USE \`${dbName}\`;`);
    console.log(`✅ Using database '${dbName}'.`);

    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`schema.sql not found at ${schemaPath}`);
    }

    const sqlScript = fs.readFileSync(schemaPath, 'utf8');
    console.log('📜 Executing schema migration script...');

    await connection.query(sqlScript);

    // Upgrade existing wide tables so dynamic template answers fit in JSON
    try {
      await connection.query('ALTER TABLE `survey_records` ADD COLUMN `fields_payload` JSON NULL');
      console.log('✅ Added fields_payload column for dynamic template answers.');
    } catch {
      console.log('ℹ️  fields_payload column already present.');
    }

    console.log(`🎉 Database Migration Completed Successfully! Database '${dbName}' and table 'survey_records' are ready.`);
    console.log('   Survey answers are stored as JSON in fields_payload — add form fields in Settings without changing the table.');
    await connection.end();
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    console.log('\n💡 Tip: Update your database connection credentials in the .env file.');
    process.exit(1);
  }
}

runMigration();
