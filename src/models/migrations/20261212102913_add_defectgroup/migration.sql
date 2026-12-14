-- AlterTable
ALTER TABLE `defect` ADD COLUMN `defectGroupId` INTEGER NULL;

-- CreateTable
CREATE TABLE `DefectGroup` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `DefectGroup_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Defect` ADD CONSTRAINT `Defect_defectGroupId_fkey` FOREIGN KEY (`defectGroupId`) REFERENCES `DefectGroup`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
