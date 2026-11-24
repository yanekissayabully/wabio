-- Несколько воронок: у каждой компании появляется основная воронка «Продажи», в неё переходят все текущие этапы.
-- Плюс обязательные поля для перехода на этап и новые события автоматизаций.

ALTER TYPE "AutomationTriggerType" ADD VALUE 'DEAL_CREATED';
ALTER TYPE "AutomationTriggerType" ADD VALUE 'STAGE_CHANGED';
ALTER TYPE "AutomationTriggerType" ADD VALUE 'DEAL_WON';
ALTER TYPE "AutomationTriggerType" ADD VALUE 'DEAL_LOST';
ALTER TYPE "AutomationTriggerType" ADD VALUE 'DEAL_STUCK';

-- CreateTable
CREATE TABLE "Pipeline" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pipeline_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Pipeline_companyId_order_idx" ON "Pipeline"("companyId", "order");

ALTER TABLE "Pipeline" ADD CONSTRAINT "Pipeline_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Основная воронка для каждой компании (id детерминированный — чтобы связать этапы одним UPDATE).
INSERT INTO "Pipeline" ("id", "companyId", "name", "order", "isDefault", "sources", "createdAt")
SELECT 'pl_' || md5(c."id"), c."id", 'Продажи', 100, true, ARRAY[]::TEXT[], CURRENT_TIMESTAMP
FROM "Company" c;

-- Этапы: сначала колонка без NOT NULL, переносим текущие этапы в основную воронку, затем делаем обязательной.
ALTER TABLE "PipelineStage" ADD COLUMN "pipelineId" TEXT,
ADD COLUMN "requiredFields" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "PipelineStage" SET "pipelineId" = 'pl_' || md5("companyId");

ALTER TABLE "PipelineStage" ALTER COLUMN "pipelineId" SET NOT NULL;

ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;
