-- AI-продавец: настройки компании, пауза в чате, отметка ответов AI
-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "aiPausedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "aiGenerated" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AiAgent" (
    "companyId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL DEFAULT '',
    "channels" TEXT[] DEFAULT ARRAY['WHATSAPP', 'INSTAGRAM', 'TELEGRAM']::TEXT[],
    "scheduleMode" TEXT NOT NULL DEFAULT 'always',
    "intervals" JSONB NOT NULL DEFAULT '[]',
    "replyDelaySec" INTEGER NOT NULL DEFAULT 10,
    "instructions" TEXT NOT NULL DEFAULT '',
    "handoffKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "handoffOnHot" BOOLEAN NOT NULL DEFAULT true,
    "managerPauseHours" INTEGER NOT NULL DEFAULT 12,
    "handoffPauseHours" INTEGER NOT NULL DEFAULT 24,
    "maxRepliesPerChat" INTEGER NOT NULL DEFAULT 20,
    "shareAppLinks" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiAgent_pkey" PRIMARY KEY ("companyId")
);

-- AddForeignKey
ALTER TABLE "AiAgent" ADD CONSTRAINT "AiAgent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

