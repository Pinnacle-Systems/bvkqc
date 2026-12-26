-- AlterTable: Fault now lists every defect code of the row, which can pass 191 characters
ALTER TABLE `InlineQualityReportRow` MODIFY `fault` TEXT NULL;
