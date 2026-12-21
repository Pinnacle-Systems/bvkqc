-- CreateTable
CREATE TABLE `FusingMachineQualityCheck` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `reportDate` DATE NOT NULL,
    `lineId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `FusingMachineQualityCheck_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `FusingMachineQualityCheck_branchId_idx`(`branchId`),
    INDEX `FusingMachineQualityCheck_lineId_idx`(`lineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FusingMachineQualityCheckRow` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `rowNo` INTEGER NOT NULL,
    `machineId` INTEGER NOT NULL,
    `operatorId` INTEGER NOT NULL,
    `hourFrom` VARCHAR(191) NOT NULL,
    `hourTo` VARCHAR(191) NOT NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `colour` VARCHAR(191) NOT NULL,
    `tempReq` DECIMAL(6, 2) NOT NULL,
    `tempAct` DECIMAL(6, 2) NOT NULL,
    `tempSample` DECIMAL(6, 2) NULL,
    `pressureReq` DECIMAL(6, 2) NOT NULL,
    `pressureAct` DECIMAL(6, 2) NOT NULL,
    `pressureSample` DECIMAL(6, 2) NULL,
    `timeReq` DECIMAL(6, 2) NOT NULL,
    `timeAct` DECIMAL(6, 2) NOT NULL,
    `remarks` VARCHAR(191) NULL,
    `result` VARCHAR(191) NOT NULL,
    `correctiveAction` VARCHAR(191) NULL,

    INDEX `FusingMachineQualityCheckRow_reportId_idx`(`reportId`),
    INDEX `FusingMachineQualityCheckRow_machineId_idx`(`machineId`),
    INDEX `FusingMachineQualityCheckRow_operatorId_idx`(`operatorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `FusingMachineQualityCheck` ADD CONSTRAINT `FusingMachineQualityCheck_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `Branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FusingMachineQualityCheck` ADD CONSTRAINT `FusingMachineQualityCheck_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `LineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FusingMachineQualityCheckRow` ADD CONSTRAINT `FusingMachineQualityCheckRow_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `FusingMachineQualityCheck`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FusingMachineQualityCheckRow` ADD CONSTRAINT `FusingMachineQualityCheckRow_machineId_fkey` FOREIGN KEY (`machineId`) REFERENCES `MachineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FusingMachineQualityCheckRow` ADD CONSTRAINT `FusingMachineQualityCheckRow_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

