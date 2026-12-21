-- CreateTable
CREATE TABLE `FinalInspectionReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `auditDate` DATE NOT NULL,
    `bySea` BOOLEAN NOT NULL DEFAULT false,
    `byAir` BOOLEAN NOT NULL DEFAULT false,
    `supplierName` VARCHAR(191) NOT NULL,
    `buyerName` VARCHAR(191) NOT NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `styleName` VARCHAR(191) NULL,
    `poNumber` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NULL,
    `auditRound` INTEGER NOT NULL,
    `orderQty` INTEGER NOT NULL,
    `packedQty` INTEGER NOT NULL,
    `colours` VARCHAR(500) NOT NULL,
    `particulars` VARCHAR(500) NULL,
    `aqlMajor` VARCHAR(10) NOT NULL,
    `aqlMinor` VARCHAR(10) NOT NULL,
    `sampleSize` INTEGER NOT NULL,
    `allowedCritical` INTEGER NOT NULL,
    `allowedMajor` INTEGER NOT NULL,
    `allowedMinor` INTEGER NOT NULL,
    `seaCartonCount` INTEGER NULL,
    `seaCartonNumbers` VARCHAR(1000) NULL,
    `airCartonCount` INTEGER NULL,
    `airCartonNumbers` VARCHAR(1000) NULL,
    `generalComments` TEXT NULL,
    `result` VARCHAR(10) NOT NULL,
    `inspectorName` VARCHAR(191) NOT NULL,
    `inspectorUserId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `FinalInspectionReport_companyId_auditDate_idx`(`companyId`, `auditDate`),
    INDEX `FinalInspectionReport_branchId_idx`(`branchId`),
    INDEX `FinalInspectionReport_inspectorUserId_idx`(`inspectorUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FinalInspectionDefect` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `sno` INTEGER NOT NULL,
    `defectName` VARCHAR(191) NOT NULL,
    `critical` INTEGER NOT NULL DEFAULT 0,
    `major` INTEGER NOT NULL DEFAULT 0,
    `minor` INTEGER NOT NULL DEFAULT 0,

    INDEX `FinalInspectionDefect_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `FinalInspectionReport` ADD CONSTRAINT `FinalInspectionReport_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `Branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FinalInspectionReport` ADD CONSTRAINT `FinalInspectionReport_inspectorUserId_fkey` FOREIGN KEY (`inspectorUserId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FinalInspectionDefect` ADD CONSTRAINT `FinalInspectionDefect_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `FinalInspectionReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
