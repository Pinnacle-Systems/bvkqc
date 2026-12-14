-- CreateTable
CREATE TABLE `MachineOilLeakage` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `reportDate` DATE NOT NULL,
    `machineId` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `userId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MachineOilLeakage_companyId_reportDate_idx`(`companyId`, `reportDate`),
    UNIQUE INDEX `MachineOilLeakage_companyId_machineId_reportDate_key`(`companyId`, `machineId`, `reportDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MachineOilLeakage` ADD CONSTRAINT `MachineOilLeakage_machineId_fkey` FOREIGN KEY (`machineId`) REFERENCES `MachineMaster`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MachineOilLeakage` ADD CONSTRAINT `MachineOilLeakage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
