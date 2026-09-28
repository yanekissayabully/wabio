-- CreateEnum
CREATE TYPE "DealAutoCreateMode" AS ENUM ('ALWAYS', 'ONLY_IF_NO_OPEN', 'NEVER_IF_ANY');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "dealAutoCreateMode" "DealAutoCreateMode" NOT NULL DEFAULT 'ONLY_IF_NO_OPEN';
