-- The hourly slots used to hold a Defect id; they now hold a whole number (count) typed on the sheet.
-- A defect id cannot be turned into a count, so any slot rows saved in the old form are cleared first.
-- Report headers and machine / operator / operation rows are kept.
DELETE FROM `InlineQualityRowSlot`;

-- DropForeignKey
ALTER TABLE `InlineQualityRowSlot` DROP FOREIGN KEY `InlineQualityRowSlot_defectId_fkey`;

-- AlterTable
ALTER TABLE `InlineQualityRowSlot` DROP COLUMN `defectId`,
    ADD COLUMN `count` INTEGER NOT NULL;

