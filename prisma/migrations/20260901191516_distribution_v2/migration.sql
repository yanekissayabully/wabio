-- CreateEnum
CREATE TYPE "ChatStatus" AS ENUM ('IN_PROGRESS', 'WAITING_CLIENT', 'PAUSED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DistributionMethod" AS ENUM ('NONE', 'WORKLOAD', 'PERCENTAGE');

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "chatStatus" "ChatStatus" NOT NULL DEFAULT 'IN_PROGRESS';

-- AlterTable
ALTER TABLE "DistributionRule" DROP COLUMN "efficiencyWeight",
DROP COLUMN "useEfficiency",
DROP COLUMN "useWorkload",
DROP COLUMN "workloadWeight",
ADD COLUMN     "method" "DistributionMethod" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "distributionCounter" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "distributionWeight" INTEGER NOT NULL DEFAULT 0;

