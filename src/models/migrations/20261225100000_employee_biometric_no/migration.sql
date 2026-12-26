-- AlterTable
ALTER TABLE `Employee` ADD COLUMN `biometricNo` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Employee_biometricNo_key` ON `Employee`(`biometricNo`);
