-- DropForeignKey
ALTER TABLE "Response" DROP CONSTRAINT "Response_raterId_fkey";

-- AlterTable
ALTER TABLE "ImportBatch" ADD COLUMN     "rowsClearedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "contractEndedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OutboxMail" ADD COLUMN     "leaderId" TEXT,
ADD COLUMN     "team" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable (G3: 응답과 응답자 분리. 먼저 fromRater를 채운 뒤 raterId를 지운다)
ALTER TABLE "Response" ADD COLUMN     "fromRater" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Response" SET "fromRater" = true WHERE "raterId" IS NOT NULL;
ALTER TABLE "Response" DROP COLUMN "raterId";
-- 기존 id(cuid)는 만든 시각이 들어 있어 Rater.submittedAt과 맞춰 볼 수 있으므로 무작위 uuid로 바꾸고,
-- 표를 새 id 순서로 다시 써서 저장 순서로도 짐작하기 어렵게 한다.
UPDATE "Response" SET "id" = gen_random_uuid()::text;
CLUSTER "Response" USING "Response_pkey";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "pulseIdleAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditLog_orgId_action_targetId_createdAt_idx" ON "AuditLog"("orgId", "action", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "ImportBatch_orgId_idx" ON "ImportBatch"("orgId");

-- CreateIndex
CREATE INDEX "LoginAttempt_at_idx" ON "LoginAttempt"("at");

-- CreateIndex
CREATE INDEX "OutboxMail_orgId_leaderId_idx" ON "OutboxMail"("orgId", "leaderId");

-- CreateIndex
CREATE INDEX "OutboxMail_createdAt_idx" ON "OutboxMail"("createdAt");

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 데이터 정리(G2)
-- 반영이 끝난 엑셀 원본 행은 바로 비운다.
UPDATE "ImportBatch" SET "rows" = '[]'::jsonb, "rowsClearedAt" = CURRENT_TIMESTAMP WHERE "status" = 'APPLIED';
-- 발송함: 리더에 관한 메일 표시(받는 사람이 같은 회사 리더), 팀원 메일 표시(설문·팀 펄스 링크 또는 제목).
UPDATE "OutboxMail" m SET "leaderId" = u."id" FROM "User" u WHERE u."orgId" = m."orgId" AND u."role" = 'LEADER' AND u."email" = m."to";
UPDATE "OutboxMail" SET "team" = true WHERE "link" ~ '/(r|p)/[^/]+$' OR "subject" LIKE '%리더십 설문 (약 3분)%' OR "subject" LIKE '%팀 펄스 (3문항, 1분)%';
-- 팀 펄스가 멈춘 채 팀원 이메일이 남은 리더는 지금부터 보관 기간을 센다.
UPDATE "User" SET "pulseIdleAt" = CURRENT_TIMESTAMP WHERE "pulseOn" = false AND cardinality("pulseEmails") > 0;
-- 팀원 메일은 링크 토큰으로 어느 리더에 관한 메일인지 찾는다(링크를 남긴 경우만).
UPDATE "OutboxMail" m SET "leaderId" = t."leaderId" FROM "Rater" r JOIN "SurveyTarget" t ON t."id" = r."targetId" WHERE m."leaderId" IS NULL AND m."link" LIKE '%/r/' || r."token";
UPDATE "OutboxMail" m SET "leaderId" = pr."leaderId" FROM "PulseInvite" i JOIN "PulseRound" pr ON pr."id" = i."roundId" WHERE m."leaderId" IS NULL AND m."link" LIKE '%/p/' || i."token";
