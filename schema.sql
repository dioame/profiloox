-- Survey entries from field devices.
-- All question answers (including ones added later in Settings) are stored in
-- fields_payload as JSON. Adding or removing template fields never requires
-- changing this table again.

CREATE TABLE IF NOT EXISTS `survey_records` (
  `record_id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `fields_payload` JSON NULL,
  `collection_date` DATE NULL,
  `synced_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_collection_date` (`collection_date`),
  INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- For databases that already have the older wide table:
-- ALTER TABLE `survey_records` ADD COLUMN `fields_payload` JSON NULL;
