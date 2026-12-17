// AI 코칭 답 평가(docs/design/2026-12-16-coach-feedback.md). 수민님 결정(2026-12-16): 평가한 리더 3명 미만이면 HR 카드 숫자를 가림.
// HR에는 회사 합계(도움·아쉬움 건수, 평가한 리더 수)만 간다. 이유 코드는 서비스 개선용이며 HR 화면에 나오지 않는다.
import { db } from "@/lib/db";
import { kstMonthStart } from "@/lib/ai-limits";

export const CHAT_FALLBACK = "지금은 AI 코치에 연결할 수 없습니다. 잠시 뒤 다시 물어봐 주세요. 계속 안 되면 HR 담당자에게 알려 주세요.";
export const FEEDBACK_MIN_LEADERS = 3;
export const REASONS = [
  { code: "fit", label: "내 상황과 안 맞아요" },
  { code: "long", label: "너무 길어요" },
  { code: "generic", label: "너무 일반적이에요" },
  { code: "diag", label: "진단 해석이 틀려요" },
  { code: "offtopic", label: "질문과 다른 답이에요" },
] as const;
const CODES = new Set<string>(REASONS.map((r) => r.code));

export type Rating = "up" | "down" | "none";

// 리더 본인의 bot 답에만 평가를 남긴다. none이면 취소(삭제). 연결 실패 안내 말풍선은 평가하지 않는다.
export async function rateAnswer(u: { id: string; orgId: string }, messageId: string, rating: Rating, reasons: string[] = []) {
  const m = await db.chatMessage.findFirst({ where: { id: messageId, leaderId: u.id, role: "bot" }, select: { id: true, text: true } });
  if (!m || m.text === CHAT_FALLBACK) return false;
  if (rating === "none") { await db.chatFeedback.deleteMany({ where: { messageId, leaderId: u.id } }); return true; }
  const helpful = rating === "up";
  const rs = helpful ? [] : [...new Set(reasons.filter((r) => CODES.has(r)))];
  await db.chatFeedback.upsert({ where: { messageId }, create: { orgId: u.orgId, leaderId: u.id, messageId, helpful, reasons: rs }, update: { helpful, reasons: rs } });
  return true;
}

type Period = { up: number; down: number; leaders: number; rate: number | null; hidden: boolean };
async function period(orgId: string, from: Date, to: Date): Promise<Period> {
  const rows = await db.chatFeedback.groupBy({ by: ["leaderId", "helpful"], where: { orgId, updatedAt: { gte: from, lt: to } }, _count: { _all: true } });
  const leaders = new Set(rows.map((r) => r.leaderId)).size;
  const up = rows.filter((r) => r.helpful).reduce((a, r) => a + r._count._all, 0);
  const down = rows.filter((r) => !r.helpful).reduce((a, r) => a + r._count._all, 0);
  const hidden = leaders > 0 && leaders < FEEDBACK_MIN_LEADERS;
  const rate = !hidden && up + down > 0 ? Math.round((up / (up + down)) * 100) : null;
  return hidden ? { up: 0, down: 0, leaders, rate: null, hidden } : { up, down, leaders, rate, hidden };
}

// 이번 달·지난달(한국 시간 기준) 회사 합계. 가린 기간은 건수도 0으로 돌려준다.
export async function orgFeedbackSummary(orgId: string, now = new Date()) {
  const thisM = kstMonthStart(now);
  const lastM = kstMonthStart(new Date(thisM.getTime() - 1));
  const [cur, prev, total] = await Promise.all([period(orgId, thisM, now), period(orgId, lastM, thisM), db.user.count({ where: { orgId, role: "LEADER" } })]);
  return { cur, prev, totalLeaders: total, monthStart: thisM };
}
