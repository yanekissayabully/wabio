-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletionOriginalCompanyId" TEXT,
ADD COLUMN     "deletionOriginalEmail" TEXT,
ADD COLUMN     "deletionRequestedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "User_deletionRequestedAt_idx" ON "User"("deletionRequestedAt");
