-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "adClickAt" TIMESTAMP(3),
ADD COLUMN     "adHeadline" TEXT,
ADD COLUMN     "adSourceId" TEXT,
ADD COLUMN     "adSourceType" TEXT,
ADD COLUMN     "adSourceUrl" TEXT,
ADD COLUMN     "ctwaClid" TEXT;

-- CreateTable
CREATE TABLE "CapiSettings" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "datasetId" TEXT,
    "testEventCode" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'KZT',
    "stageEvents" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CapiSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapiEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "dealId" TEXT,
    "contactId" TEXT,
    "eventName" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "httpStatus" INTEGER,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CapiEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CapiSettings_companyId_key" ON "CapiSettings"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "CapiEvent_eventId_key" ON "CapiEvent"("eventId");

-- CreateIndex
CREATE INDEX "CapiEvent_companyId_createdAt_idx" ON "CapiEvent"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "CapiEvent_dealId_eventName_idx" ON "CapiEvent"("dealId", "eventName");

-- AddForeignKey
ALTER TABLE "CapiSettings" ADD CONSTRAINT "CapiSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapiEvent" ADD CONSTRAINT "CapiEvent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
