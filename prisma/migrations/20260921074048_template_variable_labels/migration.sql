-- AlterTable
ALTER TABLE "Template" ADD COLUMN     "variableLabels" TEXT[] DEFAULT ARRAY[]::TEXT[];
