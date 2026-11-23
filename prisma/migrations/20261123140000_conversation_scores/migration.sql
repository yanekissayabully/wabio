-- Ежедневная AI-оценка диалогов менеджеров (lib/ai-scoring.ts).
-- CreateTable
CREATE TABLE "ConversationScore" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "userId" TEXT,
    "day" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "criteria" JSONB NOT NULL,
    "comment" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConversationScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConversationScore_companyId_day_idx" ON "ConversationScore"("companyId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "ConversationScore_contactId_day_key" ON "ConversationScore"("contactId", "day");

-- AddForeignKey
ALTER TABLE "ConversationScore" ADD CONSTRAINT "ConversationScore_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationScore" ADD CONSTRAINT "ConversationScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

