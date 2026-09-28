-- AlterTable
ALTER TABLE "DealCustomField" ADD COLUMN     "groupId" TEXT;

-- CreateTable
CREATE TABLE "DealFieldGroup" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealFieldGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactFieldGroup" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactFieldGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactCustomField" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "groupId" TEXT,
    "name" TEXT NOT NULL,
    "type" "CustomFieldType" NOT NULL DEFAULT 'TEXT',
    "options" TEXT[],
    "order" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactCustomField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactCustomValue" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "value" TEXT,

    CONSTRAINT "ContactCustomValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DealFieldGroup_companyId_idx" ON "DealFieldGroup"("companyId");

-- CreateIndex
CREATE INDEX "ContactFieldGroup_companyId_idx" ON "ContactFieldGroup"("companyId");

-- CreateIndex
CREATE INDEX "ContactCustomField_companyId_idx" ON "ContactCustomField"("companyId");

-- CreateIndex
CREATE INDEX "ContactCustomField_groupId_idx" ON "ContactCustomField"("groupId");

-- CreateIndex
CREATE INDEX "ContactCustomValue_contactId_idx" ON "ContactCustomValue"("contactId");

-- CreateIndex
CREATE INDEX "ContactCustomValue_fieldId_idx" ON "ContactCustomValue"("fieldId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactCustomValue_contactId_fieldId_key" ON "ContactCustomValue"("contactId", "fieldId");

-- CreateIndex
CREATE INDEX "DealCustomField_groupId_idx" ON "DealCustomField"("groupId");

-- AddForeignKey
ALTER TABLE "DealCustomField" ADD CONSTRAINT "DealCustomField_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "DealFieldGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealFieldGroup" ADD CONSTRAINT "DealFieldGroup_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactFieldGroup" ADD CONSTRAINT "ContactFieldGroup_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactCustomField" ADD CONSTRAINT "ContactCustomField_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactCustomField" ADD CONSTRAINT "ContactCustomField_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ContactFieldGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactCustomValue" ADD CONSTRAINT "ContactCustomValue_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactCustomValue" ADD CONSTRAINT "ContactCustomValue_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "ContactCustomField"("id") ON DELETE CASCADE ON UPDATE CASCADE;

