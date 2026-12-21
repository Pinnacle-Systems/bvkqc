-- AlterTable
ALTER TABLE `CriticalCheckPointReportRow` ADD COLUMN `supSignUserId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `CriticalCheckPointReportRow_supSignUserId_idx` ON `CriticalCheckPointReportRow`(`supSignUserId`);

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReportRow` ADD CONSTRAINT `CriticalCheckPointReportRow_supSignUserId_fkey` FOREIGN KEY (`supSignUserId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
