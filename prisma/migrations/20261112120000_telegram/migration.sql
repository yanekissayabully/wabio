-- AlterEnum
ALTER TYPE "Channel" ADD VALUE 'TELEGRAM';

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "telegramAccountId" TEXT;

-- CreateTable
CREATE TABLE "TelegramAccount" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "username" TEXT,
    "accessToken" TEXT NOT NULL,
    "webhookSecret" TEXT NOT NULL,
    "status" "WhatsAppAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TelegramAccount_botId_key" ON "TelegramAccount"("botId");

-- CreateIndex
CREATE INDEX "TelegramAccount_companyId_idx" ON "TelegramAccount"("companyId");

-- CreateIndex
CREATE INDEX "Message_telegramAccountId_idx" ON "Message"("telegramAccountId");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_telegramAccountId_fkey" FOREIGN KEY ("telegramAccountId") REFERENCES "TelegramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelegramAccount" ADD CONSTRAINT "TelegramAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
