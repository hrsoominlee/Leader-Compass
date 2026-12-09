-- AlterTable
ALTER TABLE "Habit" ADD COLUMN     "afterMiss" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "baseline" INTEGER,
ADD COLUMN     "basis" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "blockFrom" INTEGER,
ADD COLUMN     "breakAction" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "breakAt" INTEGER,
ADD COLUMN     "chain" TEXT[],
ADD COLUMN     "contract" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "contractAt" TIMESTAMP(3),
ADD COLUMN     "contractChanges" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "cueTimes" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "cues" TEXT[],
ADD COLUMN     "dropCues" TEXT[],
ADD COLUMN     "endKind" TEXT,
ADD COLUMN     "endedAt" TIMESTAMP(3),
ADD COLUMN     "endedDay" INTEGER,
ADD COLUMN     "favorite" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "gains" TEXT[],
ADD COLUMN     "incompatible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "level1Sits" TEXT[],
ADD COLUMN     "level2Sits" TEXT[],
ADD COLUMN     "levels" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "losses" TEXT[],
ADD COLUMN     "maintDay" INTEGER,
ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'day',
ADD COLUMN     "naturalResult" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "obsEndDay" INTEGER,
ADD COLUMN     "orgId" TEXT,
ADD COLUMN     "origin" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "patternA" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "patternAt" TIMESTAMP(3),
ADD COLUMN     "patternB" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "patternC" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "planAt" TIMESTAMP(3),
ADD COLUMN     "rehearsal" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "relapse" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "reminder" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "restartOf" TEXT,
ADD COLUMN     "rewardMenu" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "runDay" INTEGER,
ADD COLUMN     "selfTalk" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "situation" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "stage8Day" INTEGER,
ADD COLUMN     "stage8From" INTEGER,
ADD COLUMN     "startLevel" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'OBSERVE',
ADD COLUMN     "teamResult" TEXT NOT NULL DEFAULT '';

-- 기존 계획 이전(기획서 7장): 회사 id 채우기, 진행 중 = 이전 방식(LEGACY), 아니면 바꿈(CHANGED). 기록 방식은 일 기록.
UPDATE "Habit" h SET "orgId" = u."orgId" FROM "User" u WHERE u."id" = h."leaderId";
UPDATE "Habit" SET "state" = CASE WHEN "active" THEN 'LEGACY' ELSE 'CHANGED' END, "mode" = 'day';
UPDATE "Habit" SET "endKind" = 'CHANGE' WHERE "state" = 'CHANGED';
ALTER TABLE "Habit" ALTER COLUMN "orgId" SET NOT NULL;

-- AlterTable
ALTER TABLE "HabitLog" ADD COLUMN     "done" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'OBS',
ADD COLUMN     "level" INTEGER,
ADD COLUMN     "miss" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "none" BOOLEAN NOT NULL DEFAULT false;

-- 기존 기록: 구분 = 이전 방식, s → 1·0·아니오, f → 0·1·아니오, n → 0·0·예. day와 메모는 그대로.
UPDATE "HabitLog" SET "kind" = 'LEGACY',
  "done" = CASE WHEN "status" = 's' THEN 1 ELSE 0 END,
  "miss" = CASE WHEN "status" = 'f' THEN 1 ELSE 0 END,
  "none" = ("status" NOT IN ('s', 'f'));
ALTER TABLE "HabitLog" DROP COLUMN "status";

-- CreateTable
CREATE TABLE "HabitTarget" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "fromDay" INTEGER NOT NULL,
    "recommended" BOOLEAN NOT NULL DEFAULT false,
    "recKind" TEXT NOT NULL,
    "recValue" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitAbc" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "when" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "b" TEXT NOT NULL,
    "c" TEXT NOT NULL,
    "later" TEXT NOT NULL DEFAULT '',
    "nextChange" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitAbc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "week" INTEGER,
    "line" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitReward" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "week" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitCheck" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "restartId" TEXT,

    CONSTRAINT "HabitCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderSetting" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "cueOn" BOOLEAN NOT NULL DEFAULT true,
    "dayEndOn" BOOLEAN NOT NULL DEFAULT true,
    "dayEndTime" TEXT NOT NULL DEFAULT '18:00',

    CONSTRAINT "ReminderSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderItem" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'HELD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReminderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supporter" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL DEFAULT '',
    "email" TEXT,
    "mailOn" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'NONE',
    "stopReason" TEXT,
    "leaderConsentAt" TIMESTAMP(3),
    "leaderConsentVersion" INTEGER,
    "supporterConsentAt" TIMESTAMP(3),
    "supporterConsentVersion" INTEGER,
    "supporterAge14" BOOLEAN NOT NULL DEFAULT false,
    "acceptTokenHash" TEXT,
    "acceptExpires" TIMESTAMP(3),
    "unsubTokenHash" TEXT,
    "inviteCount" INTEGER NOT NULL DEFAULT 0,
    "lastSentWeek" INTEGER,
    "lastFailed" BOOLEAN NOT NULL DEFAULT false,
    "invitedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Supporter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupporterBlock" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "emailHmac" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupporterBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupporterMailLog" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "supporterId" TEXT,
    "kind" TEXT NOT NULL,
    "week" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'HELD',
    "providerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupporterMailLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HabitTarget_habitId_idx" ON "HabitTarget"("habitId");

-- CreateIndex
CREATE INDEX "HabitTarget_orgId_idx" ON "HabitTarget"("orgId");

-- CreateIndex
CREATE INDEX "HabitAbc_habitId_idx" ON "HabitAbc"("habitId");

-- CreateIndex
CREATE INDEX "HabitAbc_orgId_idx" ON "HabitAbc"("orgId");

-- CreateIndex
CREATE INDEX "HabitEvent_habitId_idx" ON "HabitEvent"("habitId");

-- CreateIndex
CREATE INDEX "HabitEvent_orgId_idx" ON "HabitEvent"("orgId");

-- CreateIndex
CREATE INDEX "HabitReward_orgId_idx" ON "HabitReward"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "HabitReward_habitId_week_key" ON "HabitReward"("habitId", "week");

-- CreateIndex
CREATE INDEX "HabitCheck_orgId_idx" ON "HabitCheck"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "HabitCheck_habitId_round_key" ON "HabitCheck"("habitId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderSetting_leaderId_key" ON "ReminderSetting"("leaderId");

-- CreateIndex
CREATE INDEX "ReminderItem_orgId_idx" ON "ReminderItem"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderItem_leaderId_kind_at_key" ON "ReminderItem"("leaderId", "kind", "at");

-- CreateIndex
CREATE UNIQUE INDEX "Supporter_habitId_key" ON "Supporter"("habitId");

-- CreateIndex
CREATE UNIQUE INDEX "Supporter_acceptTokenHash_key" ON "Supporter"("acceptTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Supporter_unsubTokenHash_key" ON "Supporter"("unsubTokenHash");

-- CreateIndex
CREATE INDEX "Supporter_orgId_idx" ON "Supporter"("orgId");

-- CreateIndex
CREATE INDEX "Supporter_leaderId_idx" ON "Supporter"("leaderId");

-- CreateIndex
CREATE INDEX "SupporterBlock_orgId_idx" ON "SupporterBlock"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "SupporterBlock_leaderId_emailHmac_key" ON "SupporterBlock"("leaderId", "emailHmac");

-- CreateIndex
CREATE INDEX "SupporterMailLog_orgId_idx" ON "SupporterMailLog"("orgId");

-- CreateIndex
CREATE INDEX "SupporterMailLog_createdAt_idx" ON "SupporterMailLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupporterMailLog_habitId_kind_week_key" ON "SupporterMailLog"("habitId", "kind", "week");

-- CreateIndex
CREATE INDEX "Habit_orgId_idx" ON "Habit"("orgId");

-- CreateIndex
CREATE INDEX "Habit_leaderId_active_idx" ON "Habit"("leaderId", "active");

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitTarget" ADD CONSTRAINT "HabitTarget_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitTarget" ADD CONSTRAINT "HabitTarget_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitTarget" ADD CONSTRAINT "HabitTarget_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitAbc" ADD CONSTRAINT "HabitAbc_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitAbc" ADD CONSTRAINT "HabitAbc_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitAbc" ADD CONSTRAINT "HabitAbc_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitEvent" ADD CONSTRAINT "HabitEvent_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitEvent" ADD CONSTRAINT "HabitEvent_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitEvent" ADD CONSTRAINT "HabitEvent_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitReward" ADD CONSTRAINT "HabitReward_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitReward" ADD CONSTRAINT "HabitReward_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitReward" ADD CONSTRAINT "HabitReward_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCheck" ADD CONSTRAINT "HabitCheck_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCheck" ADD CONSTRAINT "HabitCheck_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCheck" ADD CONSTRAINT "HabitCheck_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderSetting" ADD CONSTRAINT "ReminderSetting_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderSetting" ADD CONSTRAINT "ReminderSetting_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderItem" ADD CONSTRAINT "ReminderItem_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderItem" ADD CONSTRAINT "ReminderItem_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderItem" ADD CONSTRAINT "ReminderItem_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supporter" ADD CONSTRAINT "Supporter_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supporter" ADD CONSTRAINT "Supporter_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supporter" ADD CONSTRAINT "Supporter_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterBlock" ADD CONSTRAINT "SupporterBlock_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterBlock" ADD CONSTRAINT "SupporterBlock_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterMailLog" ADD CONSTRAINT "SupporterMailLog_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterMailLog" ADD CONSTRAINT "SupporterMailLog_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterMailLog" ADD CONSTRAINT "SupporterMailLog_supporterId_fkey" FOREIGN KEY ("supporterId") REFERENCES "Supporter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

