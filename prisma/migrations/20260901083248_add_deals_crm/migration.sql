-- CreateEnum
CREATE TYPE "DealStage" AS ENUM ('WORKING_CHATS', 'NEW_LEAD', 'FIRST_TOUCH', 'SELECTION_SENT', 'PREORDER', 'INVOICE_SENT', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "LossReason" AS ENUM ('EXPENSIVE', 'WENT_TO_COMPETITORS', 'OUT_OF_STOCK', 'IGNORED', 'NOT_TARGET_AUDIENCE', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'REMOTE_PAYMENT');

-- CreateEnum
CREATE TYPE "DeliveryMethod" AS ENUM ('OWN_DELIVERY', 'YANDEX', 'JET_LOGISTIC', 'TRANSPORT_COMPANY');

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "lastDealAt" TIMESTAMP(3),
ADD COLUMN     "lastDealBudget" INTEGER,
ADD COLUMN     "loyaltyScore" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "purchaseCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "stage" "DealStage" NOT NULL DEFAULT 'NEW_LEAD',
    "assigneeId" TEXT,
    "budget" INTEGER,
    "lossReason" "LossReason",
    "lossReasonOther" TEXT,
    "preorderAt" TIMESTAMP(3),
    "equipmentTypes" TEXT[],
    "extraSaleNotes" TEXT,
    "interestedIn" TEXT,
    "paymentMethod" "PaymentMethod",
    "deliveryAddress" TEXT,
    "deliveryMethod" "DeliveryMethod",
    "source" TEXT,
    "channel" TEXT,
    "utmSource" TEXT,
    "nps" INTEGER,
    "wonAt" TIMESTAMP(3),
    "lostAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Deal_companyId_stage_idx" ON "Deal"("companyId", "stage");

-- CreateIndex
CREATE INDEX "Deal_contactId_idx" ON "Deal"("contactId");

-- CreateIndex
CREATE INDEX "Deal_assigneeId_idx" ON "Deal"("assigneeId");

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
