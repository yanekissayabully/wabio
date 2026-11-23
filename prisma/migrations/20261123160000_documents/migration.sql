-- Документы для клиентов (КП, счёт, договор, акт) и реквизиты компании.
-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('QUOTE', 'INVOICE', 'CONTRACT', 'ACT');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('DRAFT', 'SENT', 'SIGNED', 'CANCELLED');

-- CreateTable
CREATE TABLE "CompanyRequisites" (
    "companyId" TEXT NOT NULL,
    "legalName" TEXT NOT NULL DEFAULT '',
    "bin" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "bankName" TEXT NOT NULL DEFAULT '',
    "iik" TEXT NOT NULL DEFAULT '',
    "bik" TEXT NOT NULL DEFAULT '',
    "kbe" TEXT NOT NULL DEFAULT '17',
    "director" TEXT NOT NULL DEFAULT '',
    "directorTitle" TEXT NOT NULL DEFAULT 'Директор',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "vatPayer" BOOLEAN NOT NULL DEFAULT false,
    "vatRate" INTEGER NOT NULL DEFAULT 16,
    "contractTerms" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyRequisites_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "dealId" TEXT,
    "contactId" TEXT,
    "type" "DocumentType" NOT NULL,
    "number" INTEGER NOT NULL,
    "clientName" TEXT NOT NULL DEFAULT '',
    "clientBin" TEXT NOT NULL DEFAULT '',
    "clientAddress" TEXT NOT NULL DEFAULT '',
    "items" JSONB NOT NULL,
    "total" INTEGER NOT NULL,
    "vatAmount" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "requisites" JSONB NOT NULL,
    "terms" TEXT NOT NULL DEFAULT '',
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "token" TEXT NOT NULL,
    "signCode" TEXT,
    "signedAt" TIMESTAMP(3),
    "signProof" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Document_token_key" ON "Document"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Document_signCode_key" ON "Document"("signCode");

-- CreateIndex
CREATE INDEX "Document_dealId_idx" ON "Document"("dealId");

-- CreateIndex
CREATE INDEX "Document_contactId_idx" ON "Document"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "Document_companyId_type_number_key" ON "Document"("companyId", "type", "number");

-- AddForeignKey
ALTER TABLE "CompanyRequisites" ADD CONSTRAINT "CompanyRequisites_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

