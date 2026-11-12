-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "telegramConnectionId" TEXT;

-- CreateTable
CREATE TABLE "TelegramBusinessConnection" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "ownerName" TEXT,
    "ownerUsername" TEXT,
    "canReply" BOOLEAN NOT NULL DEFAULT false,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramBusinessConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TelegramBusinessConnection_accountId_idx" ON "TelegramBusinessConnection"("accountId");

-- AddForeignKey
ALTER TABLE "TelegramBusinessConnection" ADD CONSTRAINT "TelegramBusinessConnection_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "TelegramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
