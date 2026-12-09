-- AlterTable
ALTER TABLE "User" ADD COLUMN     "pulseEmails" TEXT[],
ADD COLUMN     "pulseOn" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PulseRound" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PulseRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseInvite" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3),

    CONSTRAINT "PulseInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseAnswer" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "q" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "PulseAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PulseRound_orgId_idx" ON "PulseRound"("orgId");

-- CreateIndex
CREATE INDEX "PulseRound_leaderId_sentAt_idx" ON "PulseRound"("leaderId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "PulseInvite_token_key" ON "PulseInvite"("token");

-- CreateIndex
CREATE INDEX "PulseAnswer_roundId_idx" ON "PulseAnswer"("roundId");

-- AddForeignKey
ALTER TABLE "PulseRound" ADD CONSTRAINT "PulseRound_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseRound" ADD CONSTRAINT "PulseRound_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseInvite" ADD CONSTRAINT "PulseInvite_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "PulseRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseAnswer" ADD CONSTRAINT "PulseAnswer_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "PulseRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

