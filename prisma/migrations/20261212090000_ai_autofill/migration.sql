-- AlterTable
ALTER TABLE "AiSettings" ADD COLUMN     "autoFill" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "aiFilledAt" TIMESTAMP(3);
