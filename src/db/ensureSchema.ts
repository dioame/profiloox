import type { Pool, PoolConnection } from 'mysql2/promise';
import { getMySQLPool } from '@/db/mysql';
import { FIELDS_PAYLOAD_COLUMN } from '@/db/recordMapping';

let schemaReady = false;

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS \`survey_records\` (
    \`record_id\` VARCHAR(64) NOT NULL PRIMARY KEY,
    \`fields_payload\` JSON NULL,
    \`collection_date\` DATE NULL,
    \`synced_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
    \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX \`idx_collection_date\` (\`collection_date\`),
    INDEX \`idx_created_at\` (\`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

/**
 * Makes sure the records table can store dynamic template answers.
 * Safe to call on every save — only runs the upgrades once per process.
 */
export async function ensureRecordsSchema(
  pool?: Pool | PoolConnection,
  databaseName?: string
): Promise<void> {
  if (schemaReady) return;

  const db = pool || getMySQLPool();
  const dbName = databaseName || process.env.MYSQL_DATABASE || 'survey_db';

  await db.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await db.query(`USE \`${dbName}\``);
  await db.query(CREATE_TABLE_SQL);

  // Existing installs still have the old wide table — add the JSON column if missing
  try {
    await db.query(
      `ALTER TABLE \`survey_records\` ADD COLUMN \`${FIELDS_PAYLOAD_COLUMN}\` JSON NULL`
    );
  } catch {
    // Column already exists
  }

  // Soften old NOT NULL columns so payload-only saves do not fail on legacy tables
  const soften = [
    'ALTER TABLE `survey_records` MODIFY `collection_date` DATE NULL',
    'ALTER TABLE `survey_records` MODIFY `encoder_name` VARCHAR(150) NULL',
    'ALTER TABLE `survey_records` MODIFY `beneficiary_id` VARCHAR(100) NULL',
    'ALTER TABLE `survey_records` MODIFY `pcn_or_ephilid` VARCHAR(100) NULL',
    'ALTER TABLE `survey_records` MODIFY `last_name` VARCHAR(100) NULL',
    'ALTER TABLE `survey_records` MODIFY `first_name` VARCHAR(100) NULL',
    'ALTER TABLE `survey_records` MODIFY `birth_date` DATE NULL',
    'ALTER TABLE `survey_records` MODIFY `sex` VARCHAR(20) NULL',
    'ALTER TABLE `survey_records` MODIFY `mobile_number` VARCHAR(30) NULL',
    'ALTER TABLE `survey_records` MODIFY `id_verification_method` VARCHAR(100) NULL',
    'ALTER TABLE `survey_records` MODIFY `nominated_fsp` VARCHAR(200) NULL'
  ];

  for (const sql of soften) {
    try {
      await db.query(sql);
    } catch {
      // Column may not exist on a fresh payload-only table
    }
  }

  schemaReady = true;
}

/** Force the next ensureRecordsSchema call to re-check (e.g. after a failed upgrade). */
export function resetSchemaCache(): void {
  schemaReady = false;
}
