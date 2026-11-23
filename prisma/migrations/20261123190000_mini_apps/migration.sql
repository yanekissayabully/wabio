-- Приложения компании (MiniApp), AI-выводы по оценкам диалогов, updatedAt у ConversationScore
-- AlterTable
ALTER TABLE "ConversationScore" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "ScoringInsight" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "report" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScoringInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MiniApp" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "html" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "templateKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MiniApp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MiniAppVersion" (
    "id" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,
    "prompt" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MiniAppVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MiniAppRecord" (
    "id" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "collection" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'internal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MiniAppRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScoringInsight_companyId_createdAt_idx" ON "ScoringInsight"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MiniApp_slug_key" ON "MiniApp"("slug");

-- CreateIndex
CREATE INDEX "MiniApp_companyId_idx" ON "MiniApp"("companyId");

-- CreateIndex
CREATE INDEX "MiniAppVersion_appId_createdAt_idx" ON "MiniAppVersion"("appId", "createdAt");

-- CreateIndex
CREATE INDEX "MiniAppRecord_appId_collection_createdAt_idx" ON "MiniAppRecord"("appId", "collection", "createdAt");

-- AddForeignKey
ALTER TABLE "ScoringInsight" ADD CONSTRAINT "ScoringInsight_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MiniApp" ADD CONSTRAINT "MiniApp_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MiniAppVersion" ADD CONSTRAINT "MiniAppVersion_appId_fkey" FOREIGN KEY ("appId") REFERENCES "MiniApp"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MiniAppRecord" ADD CONSTRAINT "MiniAppRecord_appId_fkey" FOREIGN KEY ("appId") REFERENCES "MiniApp"("id") ON DELETE CASCADE ON UPDATE CASCADE;

