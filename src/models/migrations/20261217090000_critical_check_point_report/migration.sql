-- CreateTable
CREATE TABLE `CriticalCheckPointReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `reportDate` DATE NOT NULL,
    `machineId` INTEGER NOT NULL,
    `employeeId` INTEGER NOT NULL,
    `operationId` INTEGER NOT NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `colour` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CriticalCheckPointReport_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `CriticalCheckPointReport_machineId_idx`(`machineId`),
    INDEX `CriticalCheckPointReport_employeeId_idx`(`employeeId`),
    INDEX `CriticalCheckPointReport_operationId_idx`(`operationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CriticalCheckPointReportRow` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `rowNo` INTEGER NOT NULL,
    `hourFrom` VARCHAR(191) NOT NULL,
    `hourTo` VARCHAR(191) NOT NULL,
    `chkQty` INTEGER NOT NULL,
    `operationId` INTEGER NOT NULL,
    `defectId` INTEGER NOT NULL,
    `okPcs` INTEGER NOT NULL,
    `totalDefect` INTEGER NOT NULL,
    `rectified` VARCHAR(191) NULL,
    `supSign` VARCHAR(191) NULL,

    INDEX `CriticalCheckPointReportRow_reportId_idx`(`reportId`),
    INDEX `CriticalCheckPointReportRow_operationId_idx`(`operationId`),
    INDEX `CriticalCheckPointReportRow_defectId_idx`(`defectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReport` ADD CONSTRAINT `CriticalCheckPointReport_machineId_fkey` FOREIGN KEY (`machineId`) REFERENCES `MachineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReport` ADD CONSTRAINT `CriticalCheckPointReport_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReport` ADD CONSTRAINT `CriticalCheckPointReport_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Process`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReportRow` ADD CONSTRAINT `CriticalCheckPointReportRow_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `CriticalCheckPointReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReportRow` ADD CONSTRAINT `CriticalCheckPointReportRow_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Process`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CriticalCheckPointReportRow` ADD CONSTRAINT `CriticalCheckPointReportRow_defectId_fkey` FOREIGN KEY (`defectId`) REFERENCES `Defect`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
