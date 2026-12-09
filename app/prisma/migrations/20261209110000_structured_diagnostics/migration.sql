-- AlterTable
ALTER TABLE "Diagnostic" ADD COLUMN     "detectedBy" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "fileId" TEXT,
ADD COLUMN     "hiddenSignals" TEXT[],
ADD COLUMN     "instrument" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "legacy" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "norm" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "pageCount" INTEGER,
ADD COLUMN     "replacesId" TEXT,
ADD COLUMN     "reportEdition" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "DiagnosticScore" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "diagnosticId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "scaleKey" TEXT,
    "scaleLabel" TEXT NOT NULL,
    "parentScaleKey" TEXT,
    "dim" TEXT,
    "scoreType" TEXT NOT NULL,
    "subtype" TEXT,
    "value" DOUBLE PRECISION,
    "valueText" TEXT,
    "min" DOUBLE PRECISION,
    "max" DOUBLE PRECISION,
    "raterGroup" TEXT NOT NULL DEFAULT 'self',
    "raterCount" INTEGER,
    "bandPrinted" TEXT,
    "bandComputed" TEXT,
    "bandConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "norm" TEXT,
    "evidencePage" INTEGER,
    "evidenceLocator" TEXT NOT NULL DEFAULT '',
    "evidenceReadFrom" TEXT,
    "confidence" TEXT NOT NULL DEFAULT 'high',
    "confidenceReasons" TEXT[],
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "origin" TEXT NOT NULL DEFAULT 'ai',
    "aiValue" DOUBLE PRECISION,
    "aiValueText" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiagnosticScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiagnosticFile" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "keyId" TEXT NOT NULL,
    "iv" BYTEA NOT NULL,
    "tag" BYTEA NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiagnosticFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiagnosticScore_diagnosticId_idx" ON "DiagnosticScore"("diagnosticId");

-- CreateIndex
CREATE INDEX "DiagnosticScore_orgId_idx" ON "DiagnosticScore"("orgId");

-- CreateIndex
CREATE INDEX "DiagnosticFile_orgId_idx" ON "DiagnosticFile"("orgId");

-- CreateIndex
CREATE INDEX "DiagnosticFile_expiresAt_idx" ON "DiagnosticFile"("expiresAt");

-- AddForeignKey
ALTER TABLE "Diagnostic" ADD CONSTRAINT "Diagnostic_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "DiagnosticFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticScore" ADD CONSTRAINT "DiagnosticScore_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticScore" ADD CONSTRAINT "DiagnosticScore_diagnosticId_fkey" FOREIGN KEY ("diagnosticId") REFERENCES "Diagnostic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticFile" ADD CONSTRAINT "DiagnosticFile_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 데이터 이전 1: 결과지 줄글 요약(FILE)은 "구조화 전 진단"으로 표시하고 그대로 둔다(확정 상태 유지).
UPDATE "Diagnostic" SET "legacy" = true WHERE "kind" = 'FILE';

-- 데이터 이전 2: 앱 설문(SURVEY)·엑셀 일괄(BULK) 진단은 LeaderScore 숫자를 사내 360 점수 줄로 옮긴다.
-- 영역마다 본인(self) 한 줄, 타인 한 줄(앱 설문은 팀원 direct_reports, 엑셀은 본인 제외 전체 all_others). 5점 척도.
-- 같은 계산을 앱 코드(lib/diag-scores.ts writeInhouse360FromLeaderScores)도 새 설문·엑셀 반영 때 한다.
UPDATE "Diagnostic" SET "instrument" = 'inhouse_360', "detectedBy" = 'auto' WHERE "kind" IN ('SURVEY', 'BULK');

INSERT INTO "DiagnosticScore" ("id", "orgId", "diagnosticId", "order", "scaleKey", "scaleLabel", "dim", "scoreType", "value", "min", "max", "raterGroup", "raterCount", "evidenceLocator", "evidenceReadFrom", "confidence", "confidenceReasons", "resolved", "origin", "updatedAt")
SELECT 'mig' || md5(d."id" || ls."id" || g.grp), d."orgId", d."id",
       (CASE ls."dim" WHEN 'dir' THEN 0 WHEN 'exec' THEN 1 WHEN 'grow' THEN 2 WHEN 'collab' THEN 3 WHEN 'comm' THEN 4 WHEN 'change' THEN 5 ELSE 9 END) * 2 + g.o,
       ls."dim",
       CASE ls."dim" WHEN 'dir' THEN '방향 제시' WHEN 'exec' THEN '실행·성과' WHEN 'grow' THEN '구성원 육성' WHEN 'collab' THEN '협업' WHEN 'comm' THEN '경청·소통' WHEN 'change' THEN '변화 관리' ELSE ls."dim" END,
       ls."dim", 'rating',
       CASE g.grp WHEN 'self' THEN ls."self" ELSE ls."others" END,
       1, 5,
       CASE WHEN g.grp = 'self' THEN 'self' WHEN d."kind" = 'SURVEY' THEN 'direct_reports' ELSE 'all_others' END,
       CASE WHEN g.grp = 'self' THEN 1 WHEN ls."raters" > 0 THEN ls."raters" ELSE NULL END,
       CASE d."kind" WHEN 'SURVEY' THEN '앱 설문 집계' ELSE '엑셀 일괄 집계' END,
       'printed_number', 'high', ARRAY[]::TEXT[], true, 'system', CURRENT_TIMESTAMP
FROM "Diagnostic" d
JOIN "LeaderScore" ls ON ls."leaderId" = d."leaderId" AND ls."refId" = d."refId" AND ls."orgId" = d."orgId"
CROSS JOIN (VALUES ('self', 0), ('others', 1)) AS g(grp, o)
WHERE d."kind" IN ('SURVEY', 'BULK')
  AND (CASE g.grp WHEN 'self' THEN ls."self" ELSE ls."others" END) IS NOT NULL;
