-- CreateTable
CREATE TABLE `EndLineCheckingReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `reportDate` DATE NOT NULL,
    `lineId` INTEGER NOT NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `colour` VARCHAR(191) NOT NULL,
    `topDefect1` VARCHAR(191) NULL,
    `rootCause1` VARCHAR(191) NULL,
    `correctiveAction1` VARCHAR(191) NULL,
    `topDefect2` VARCHAR(191) NULL,
    `rootCause2` VARCHAR(191) NULL,
    `correctiveAction2` VARCHAR(191) NULL,
    `topDefect3` VARCHAR(191) NULL,
    `rootCause3` VARCHAR(191) NULL,
    `correctiveAction3` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EndLineCheckingReport_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `EndLineCheckingReport_branchId_idx`(`branchId`),
    INDEX `EndLineCheckingReport_lineId_idx`(`lineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EndLineCheckingHour` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `hourNo` INTEGER NOT NULL,
    `prodOutput` INTEGER NOT NULL,
    `goodPcs` INTEGER NOT NULL,

    UNIQUE INDEX `EndLineCheckingHour_reportId_hourNo_key`(`reportId`, `hourNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EndLineCheckingDefect` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `hourId` INTEGER NOT NULL,
    `defect` VARCHAR(191) NOT NULL,
    `qty` INTEGER NOT NULL,
    `code` VARCHAR(191) NULL,

    INDEX `EndLineCheckingDefect_hourId_idx`(`hourId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `EndLineCheckingReport` ADD CONSTRAINT `EndLineCheckingReport_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `Branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EndLineCheckingReport` ADD CONSTRAINT `EndLineCheckingReport_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `LineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EndLineCheckingHour` ADD CONSTRAINT `EndLineCheckingHour_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `EndLineCheckingReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EndLineCheckingDefect` ADD CONSTRAINT `EndLineCheckingDefect_hourId_fkey` FOREIGN KEY (`hourId`) REFERENCES `EndLineCheckingHour`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

