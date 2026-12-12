-- AlterEnum
ALTER TYPE "CustomFieldType" ADD VALUE 'BOOLEAN';
ALTER TYPE "CustomFieldType" ADD VALUE 'PHONE';
ALTER TYPE "CustomFieldType" ADD VALUE 'TIME';

-- AlterTable
ALTER TABLE "DealCustomField" ADD COLUMN     "pipelineIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "DealFieldGroup" ADD COLUMN     "pipelineIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
