-- CreateTable
CREATE TABLE `InlineQualityReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `reportDate` DATE NOT NULL,
    `lineId` INTEGER NOT NULL,
    `style` VARCHAR(191) NOT NULL,
    `ioNo` VARCHAR(191) NULL,
    `colour` VARCHAR(191) NULL,
    `product` VARCHAR(191) NOT NULL,
    `buyerName` VARCHAR(191) NOT NULL,
    `capDefectId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `InlineQualityReport_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `InlineQualityReport_lineId_idx`(`lineId`),
    INDEX `InlineQualityReport_capDefectId_idx`(`capDefectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InlineQualityReportRow` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `rowNo` INTEGER NOT NULL,
    `machineId` INTEGER NOT NULL,
    `operatorId` INTEGER NOT NULL,
    `operationId` INTEGER NOT NULL,
    `spi` VARCHAR(191) NULL,
    `needleType` VARCHAR(191) NULL,
    `needleSize` VARCHAR(191) NULL,
    `needleChangeTime` VARCHAR(191) NULL,
    `fault` VARCHAR(191) NULL,
    `capDefectId` INTEGER NULL,

    INDEX `InlineQualityReportRow_reportId_idx`(`reportId`),
    INDEX `InlineQualityReportRow_machineId_idx`(`machineId`),
    INDEX `InlineQualityReportRow_operatorId_idx`(`operatorId`),
    INDEX `InlineQualityReportRow_operationId_idx`(`operationId`),
    INDEX `InlineQualityReportRow_capDefectId_idx`(`capDefectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InlineQualityRowSlot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `rowId` INTEGER NOT NULL,
    `slot` INTEGER NOT NULL,
    `defectId` INTEGER NOT NULL,

    INDEX `InlineQualityRowSlot_defectId_idx`(`defectId`),
    UNIQUE INDEX `InlineQualityRowSlot_rowId_slot_key`(`rowId`, `slot`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `InlineQualityReport` ADD CONSTRAINT `InlineQualityReport_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `LineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReport` ADD CONSTRAINT `InlineQualityReport_capDefectId_fkey` FOREIGN KEY (`capDefectId`) REFERENCES `Defect`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReportRow` ADD CONSTRAINT `InlineQualityReportRow_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `InlineQualityReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReportRow` ADD CONSTRAINT `InlineQualityReportRow_machineId_fkey` FOREIGN KEY (`machineId`) REFERENCES `MachineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReportRow` ADD CONSTRAINT `InlineQualityReportRow_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReportRow` ADD CONSTRAINT `InlineQualityReportRow_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Process`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityReportRow` ADD CONSTRAINT `InlineQualityReportRow_capDefectId_fkey` FOREIGN KEY (`capDefectId`) REFERENCES `Defect`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityRowSlot` ADD CONSTRAINT `InlineQualityRowSlot_rowId_fkey` FOREIGN KEY (`rowId`) REFERENCES `InlineQualityReportRow`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityRowSlot` ADD CONSTRAINT `InlineQualityRowSlot_defectId_fkey` FOREIGN KEY (`defectId`) REFERENCES `Defect`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

