-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('WHATSAPP', 'INSTAGRAM');

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "channel" "Channel" NOT NULL DEFAULT 'WHATSAPP',
ADD COLUMN     "igUsername" TEXT;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "instagramAccountId" TEXT,
ADD COLUMN     "mediaUrl" TEXT,
ALTER COLUMN "whatsappAccountId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "InstagramAccount" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "igUserId" TEXT NOT NULL,
    "username" TEXT,
    "accessToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "status" "WhatsAppAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstagramAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InstagramAccount_igUserId_key" ON "InstagramAccount"("igUserId");

-- CreateIndex
CREATE INDEX "InstagramAccount_companyId_idx" ON "InstagramAccount"("companyId");

-- CreateIndex
CREATE INDEX "Message_instagramAccountId_idx" ON "Message"("instagramAccountId");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstagramAccount" ADD CONSTRAINT "InstagramAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
