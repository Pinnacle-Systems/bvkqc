-- AlterTable
ALTER TABLE `machinemaster` ADD COLUMN `lineId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `MachineMaster_lineId_idx` ON `MachineMaster`(`lineId`);

-- AddForeignKey
ALTER TABLE `MachineMaster` ADD CONSTRAINT `MachineMaster_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `LineMaster`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
