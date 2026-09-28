-- AlterTable
ALTER TABLE "Template" ADD COLUMN     "displayName" TEXT;

-- CreateTable
CREATE TABLE "Snippet" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Snippet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Snippet_companyId_idx" ON "Snippet"("companyId");

-- AddForeignKey
ALTER TABLE "Snippet" ADD CONSTRAINT "Snippet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
