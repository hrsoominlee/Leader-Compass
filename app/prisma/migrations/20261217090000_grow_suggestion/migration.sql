-- CreateTable
CREATE TABLE "GrowSuggestion" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrowSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrowSuggestion_leaderId_key" ON "GrowSuggestion"("leaderId");

-- CreateIndex
CREATE INDEX "GrowSuggestion_orgId_idx" ON "GrowSuggestion"("orgId");

-- AddForeignKey
ALTER TABLE "GrowSuggestion" ADD CONSTRAINT "GrowSuggestion_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrowSuggestion" ADD CONSTRAINT "GrowSuggestion_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

