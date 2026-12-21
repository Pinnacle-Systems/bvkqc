-- CreateTable
CREATE TABLE `FirstOutputInspection` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `inspectionType` VARCHAR(191) NOT NULL,
    `reportDate` DATE NOT NULL,
    `styleNo` VARCHAR(191) NOT NULL,
    `colour` VARCHAR(191) NOT NULL,
    `poNo` VARCHAR(191) NULL,
    `orderQty` INTEGER NULL,
    `nqaId` INTEGER NULL,
    `qaId` INTEGER NULL,
    `productionStatus` VARCHAR(191) NOT NULL,
    `pcsChecked` INTEGER NOT NULL,
    `defectivePcs` INTEGER NOT NULL,
    `defectPercent` DECIMAL(5, 2) NOT NULL,
    `firstOfBulk` VARCHAR(191) NULL,
    `observations` TEXT NULL,
    `measurement` TEXT NULL,
    `correctiveAction` TEXT NULL,
    `qaComments` TEXT NULL,
    `result` VARCHAR(191) NOT NULL,
    `resubmission` BOOLEAN NOT NULL,
    `headOfProductionId` INTEGER NULL,
    `qcId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `FirstOutputInspection_companyId_reportDate_idx`(`companyId`, `reportDate`),
    INDEX `FirstOutputInspection_branchId_idx`(`branchId`),
    INDEX `FirstOutputInspection_nqaId_idx`(`nqaId`),
    INDEX `FirstOutputInspection_qaId_idx`(`qaId`),
    INDEX `FirstOutputInspection_headOfProductionId_idx`(`headOfProductionId`),
    INDEX `FirstOutputInspection_qcId_idx`(`qcId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `FirstOutputInspection` ADD CONSTRAINT `FirstOutputInspection_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `Branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirstOutputInspection` ADD CONSTRAINT `FirstOutputInspection_nqaId_fkey` FOREIGN KEY (`nqaId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirstOutputInspection` ADD CONSTRAINT `FirstOutputInspection_qaId_fkey` FOREIGN KEY (`qaId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirstOutputInspection` ADD CONSTRAINT `FirstOutputInspection_headOfProductionId_fkey` FOREIGN KEY (`headOfProductionId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirstOutputInspection` ADD CONSTRAINT `FirstOutputInspection_qcId_fkey` FOREIGN KEY (`qcId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

