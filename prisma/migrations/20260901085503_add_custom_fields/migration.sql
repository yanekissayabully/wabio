-- CreateEnum
CREATE TYPE "CustomFieldType" AS ENUM ('TEXT', 'NUMBER', 'DATE', 'SELECT');

-- CreateTable
CREATE TABLE "DealCustomField" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "CustomFieldType" NOT NULL DEFAULT 'TEXT',
    "options" TEXT[],
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealCustomField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealCustomValue" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "value" TEXT,

    CONSTRAINT "DealCustomValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DealCustomField_companyId_idx" ON "DealCustomField"("companyId");

-- CreateIndex
CREATE INDEX "DealCustomValue_dealId_idx" ON "DealCustomValue"("dealId");

-- CreateIndex
CREATE INDEX "DealCustomValue_fieldId_idx" ON "DealCustomValue"("fieldId");

-- CreateIndex
CREATE UNIQUE INDEX "DealCustomValue_dealId_fieldId_key" ON "DealCustomValue"("dealId", "fieldId");

-- AddForeignKey
ALTER TABLE "DealCustomField" ADD CONSTRAINT "DealCustomField_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealCustomValue" ADD CONSTRAINT "DealCustomValue_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealCustomValue" ADD CONSTRAINT "DealCustomValue_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "DealCustomField"("id") ON DELETE CASCADE ON UPDATE CASCADE;
