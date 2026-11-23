-- Фоновые задания генерации приложений AI
-- CreateTable
CREATE TABLE "MiniAppJob" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "appId" TEXT,
    "responseId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT NOT NULL DEFAULT '',
    "resultAppId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MiniAppJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MiniAppJob_companyId_createdAt_idx" ON "MiniAppJob"("companyId", "createdAt");

