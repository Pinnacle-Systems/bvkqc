-- CreateTable
CREATE TABLE `MeasurementCheckReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `reportDate` DATE NOT NULL,
    `stage` VARCHAR(191) NULL,
    `orderNo` VARCHAR(191) NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `colour` VARCHAR(191) NOT NULL,
    `fabric` VARCHAR(191) NULL,
    `gsm` VARCHAR(191) NULL,
    `destination` VARCHAR(191) NULL,
    `toNo` VARCHAR(191) NULL,
    `poNo` VARCHAR(191) NULL,
    `orderQty` INTEGER NULL,
    `inspectionQty` INTEGER NULL,
    `pieceCount` INTEGER NOT NULL,
    `comments` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MeasurementCheckReport_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `MeasurementCheckReport_companyId_styleNo_idx`(`companyId`, `styleNo`),
    INDEX `MeasurementCheckReport_branchId_idx`(`branchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeasurementCheckSize` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `sizeNo` INTEGER NOT NULL,
    `size` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `MeasurementCheckSize_reportId_sizeNo_key`(`reportId`, `sizeNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeasurementCheckPoint` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `rowNo` INTEGER NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `tolerance` DECIMAL(7, 4) NOT NULL,

    INDEX `MeasurementCheckPoint_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeasurementCheckValue` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pointId` INTEGER NOT NULL,
    `sizeNo` INTEGER NOT NULL,
    `spec` DECIMAL(8, 4) NULL,
    `dev1` DECIMAL(7, 4) NULL,
    `dev2` DECIMAL(7, 4) NULL,
    `dev3` DECIMAL(7, 4) NULL,
    `dev4` DECIMAL(7, 4) NULL,
    `dev5` DECIMAL(7, 4) NULL,

    UNIQUE INDEX `MeasurementCheckValue_pointId_sizeNo_key`(`pointId`, `sizeNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MeasurementCheckReport` ADD CONSTRAINT `MeasurementCheckReport_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `Branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeasurementCheckSize` ADD CONSTRAINT `MeasurementCheckSize_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `MeasurementCheckReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeasurementCheckPoint` ADD CONSTRAINT `MeasurementCheckPoint_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `MeasurementCheckReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeasurementCheckValue` ADD CONSTRAINT `MeasurementCheckValue_pointId_fkey` FOREIGN KEY (`pointId`) REFERENCES `MeasurementCheckPoint`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

