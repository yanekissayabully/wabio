-- DropForeignKey
ALTER TABLE "Deal" DROP CONSTRAINT "Deal_stageId_fkey";

-- DropIndex
DROP INDEX "Deal_companyId_stage_idx";

-- AlterTable
ALTER TABLE "Deal" DROP COLUMN "stage",
ALTER COLUMN "stageId" SET NOT NULL;

-- DropEnum
DROP TYPE "DealStage";

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "PipelineStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

