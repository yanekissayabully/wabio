-- CreateTable
CREATE TABLE "SalesCall" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "companyId" TEXT,
    "createdBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'live',
    "brief" JSONB,
    "analyzedAt" TIMESTAMP(3),
    "analyzedLen" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesCallChunk" (
    "id" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "offsetMs" INTEGER NOT NULL,
    "speaker" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesCallChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalesCall_createdAt_idx" ON "SalesCall"("createdAt");

-- CreateIndex
CREATE INDEX "SalesCallChunk_callId_offsetMs_idx" ON "SalesCallChunk"("callId", "offsetMs");

-- AddForeignKey
ALTER TABLE "SalesCall" ADD CONSTRAINT "SalesCall_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesCallChunk" ADD CONSTRAINT "SalesCallChunk_callId_fkey" FOREIGN KEY ("callId") REFERENCES "SalesCall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

