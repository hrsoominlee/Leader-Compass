-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "bankSeededAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "bankId" TEXT;

-- CreateTable
CREATE TABLE "QuestionFolder" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankQuestion" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "folderId" TEXT,
    "text" TEXT NOT NULL,
    "dim" TEXT NOT NULL,
    "open" BOOLEAN NOT NULL DEFAULT false,
    "origin" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "goal" TEXT NOT NULL DEFAULT '',
    "checks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "BankQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuestionFolder_orgId_name_key" ON "QuestionFolder"("orgId", "name");

-- CreateIndex
CREATE INDEX "BankQuestion_orgId_deletedAt_idx" ON "BankQuestion"("orgId", "deletedAt");

-- CreateIndex
CREATE INDEX "BankQuestion_folderId_idx" ON "BankQuestion"("folderId");

-- CreateIndex
CREATE INDEX "Question_bankId_idx" ON "Question"("bankId");

-- AddForeignKey
ALTER TABLE "QuestionFolder" ADD CONSTRAINT "QuestionFolder_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankQuestion" ADD CONSTRAINT "BankQuestion_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankQuestion" ADD CONSTRAINT "BankQuestion_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "QuestionFolder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

