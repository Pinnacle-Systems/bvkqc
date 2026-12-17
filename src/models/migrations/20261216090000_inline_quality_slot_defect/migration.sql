-- CreateTable
CREATE TABLE `InlineQualityRowSlotDefect` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slotId` INTEGER NOT NULL,
    `defectId` INTEGER NOT NULL,
    `count` INTEGER NOT NULL,

    INDEX `InlineQualityRowSlotDefect_defectId_idx`(`defectId`),
    UNIQUE INDEX `InlineQualityRowSlotDefect_slotId_defectId_key`(`slotId`, `defectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `InlineQualityRowSlotDefect` ADD CONSTRAINT `InlineQualityRowSlotDefect_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `InlineQualityRowSlot`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InlineQualityRowSlotDefect` ADD CONSTRAINT `InlineQualityRowSlotDefect_defectId_fkey` FOREIGN KEY (`defectId`) REFERENCES `Defect`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
