-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "reengagementAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "npsRequestedAt" TIMESTAMP(3),
ADD COLUMN     "paymentCheckAt" TIMESTAMP(3),
ADD COLUMN     "slaReminderAt" TIMESTAMP(3),
ADD COLUMN     "stageEnteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

