-- AlterTable
ALTER TABLE "User" ADD COLUMN     "consentVersion" INTEGER NOT NULL DEFAULT 0;


-- 팀원 코멘트를 HR 진단 확인 화면에서 빼기: 점수형 진단(앱 설문·엑셀 일괄)의 detail에서 "팀원 코멘트(익명): ..." 줄부터 끝까지 지운다.
-- 코멘트 원문은 LeaderComment에 그대로 남아 리더 본인 화면에서만 보인다.
UPDATE "Diagnostic"
SET "detail" = btrim(regexp_replace("detail", '\n?팀원 코멘트\(익명\):.*$', ''), E'\n')
WHERE "kind" IN ('SURVEY', 'BULK') AND "detail" LIKE '%팀원 코멘트(익명):%';

-- 실제 메일로 이미 보낸 팀원 응답 링크(/r/, /p/)는 발송함에서 지운다(HR 대리 응답·응답 여부 확인 방지).
UPDATE "OutboxMail"
SET "link" = ''
WHERE "sentAt" IS NOT NULL AND "link" ~ '/(r|p)/[^/]+$';
