-- 성장 계획 단계 설명 카드를 본 단계(리더 단위)
ALTER TABLE "User" ADD COLUMN "growthSeenSteps" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
