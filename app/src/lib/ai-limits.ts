import { AsyncLocalStorage } from "node:async_hooks";
import { db } from "./db";

// AI 사용 한도와 사용량 기록. 기획: docs/specs/2026-12-15-ai-safeguards.md
// 한도 숫자는 환경변수로 바꿀 수 있다(배포 화면에서). 돈 기준 최종 상한은 Anthropic 콘솔의 월 사용 한도가 맡는다.

export type AiKind = "chat" | "summary" | "extract" | "survey" | "mapping" | "synthesis" | "suggest"; // suggest: 성장 계획 행동 제안(리더)
export type AiScope = { orgId: string; userId?: string | null; kind: AiKind };

// 서버 액션·화면이 AI를 부르기 전에 "누가, 무엇으로" 부르는지 감싼다. lib/ai.ts가 읽어 한도 확인과 기록에 쓴다.
export const aiScope = new AsyncLocalStorage<AiScope>();
export const withAi = <T>(s: AiScope, fn: () => Promise<T>) => aiScope.run(s, fn);

const num = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) ? Number(v) : d);
export const LIMITS = {
  chatPerDay: () => num(process.env.AI_CHAT_PER_DAY, 30), // 리더 1명, 하루(한국 시간) 질문 수
  chatPerMonth: () => num(process.env.AI_CHAT_PER_MONTH, 300), // 리더 1명, 한 달 질문 수
  orgHrPerDay: () => num(process.env.AI_ORG_HR_PER_DAY, 60), // 회사 1곳, 하루 HR 쪽 AI 작업(결과지 읽기, 문항 만들기 등) 수
  orgChatPerMonth: () => num(process.env.AI_ORG_CHAT_PER_MONTH, 3000), // 회사 1곳, 한 달 코칭 질문 합계
  suggestPerDay: () => num(process.env.AI_SUGGEST_PER_DAY, 5), // 리더 1명, 하루 성장 계획 행동 제안 만들기 수(다시 제안받기 포함). 회사 하루 한도(orgHrPerDay)에도 함께 센다
};

// 리더 1명의 오늘 행동 제안 만들기 횟수 확인(lib/grow-suggest.ts). 회사 하루 한도는 호출 직전에 lib/ai.ts가 따로 본다.
export async function suggestGate(u: { id: string; orgId: string }, now = new Date()): Promise<Gate> {
  const n = await db.aiUsage.count({ where: { orgId: u.orgId, userId: u.id, kind: "suggest", createdAt: { gte: kstDayStart(now) } } });
  if (n >= LIMITS.suggestPerDay()) return { ok: false, reason: `오늘 행동 제안을 ${LIMITS.suggestPerDay()}번 받으셨어요. 내일 다시 받을 수 있어요.` };
  return { ok: true, leftToday: LIMITS.suggestPerDay() - n };
}
export const CHAT_BUSY_SEC = 90; // 앞 질문의 답을 기다리는 동안 새 질문을 받지 않는 시간

// 한국 시간 기준 오늘 0시, 이번 달 1일 0시(UTC Date로)
const KST = 9 * 3600_000;
export function kstDayStart(now = new Date()) {
  const k = new Date(now.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST);
}
export function kstMonthStart(now = new Date()) {
  const k = new Date(now.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - KST);
}

export type Gate = { ok: true; leftToday: number } | { ok: false; reason: string };

// 리더가 질문을 보내기 전 확인. 질문 수는 리더가 보낸 메시지(ChatMessage role=me)로 센다.
export async function chatGate(u: { id: string; orgId: string }, now = new Date()): Promise<Gate> {
  const last = await db.chatMessage.findFirst({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, select: { role: true, createdAt: true } });
  if (last?.role === "me" && now.getTime() - last.createdAt.getTime() < CHAT_BUSY_SEC * 1000)
    return { ok: false, reason: "앞 질문의 답을 만들고 있어요. 답이 온 뒤에 다시 보내 주세요." };
  const [day, month, orgMonth] = await Promise.all([
    db.chatMessage.count({ where: { leaderId: u.id, role: "me", createdAt: { gte: kstDayStart(now) } } }),
    db.chatMessage.count({ where: { leaderId: u.id, role: "me", createdAt: { gte: kstMonthStart(now) } } }),
    db.chatMessage.count({ where: { role: "me", createdAt: { gte: kstMonthStart(now) }, leader: { orgId: u.orgId } } }),
  ]);
  if (month >= LIMITS.chatPerMonth()) return { ok: false, reason: `이번 달 질문 ${LIMITS.chatPerMonth()}번을 모두 쓰셨어요. 다음 달 1일에 다시 열립니다.` };
  if (orgMonth >= LIMITS.orgChatPerMonth()) return { ok: false, reason: "회사 전체의 이번 달 AI 코칭 사용량이 한도에 닿았어요. HR 담당자에게 알려 주세요." };
  if (day >= LIMITS.chatPerDay()) return { ok: false, reason: `오늘 질문 ${LIMITS.chatPerDay()}번을 모두 쓰셨어요. 내일 0시에 다시 열립니다.` };
  return { ok: true, leftToday: LIMITS.chatPerDay() - day };
}

// HR 쪽 AI 작업(코칭 제외) 하루 한도. lib/ai.ts가 호출 직전에 확인한다.
export async function orgGate(orgId: string, now = new Date()): Promise<Gate> {
  const n = await db.aiUsage.count({ where: { orgId, kind: { not: "chat" }, createdAt: { gte: kstDayStart(now) } } });
  if (n >= LIMITS.orgHrPerDay()) return { ok: false, reason: `오늘 회사의 AI 작업 ${LIMITS.orgHrPerDay()}번을 모두 썼어요. 내일 다시 시도하거나 직접 입력해 주세요.` };
  return { ok: true, leftToday: LIMITS.orgHrPerDay() - n };
}

export async function recordUsage(s: AiScope, inputTokens: number, outputTokens: number, ok: boolean) {
  try {
    await db.aiUsage.create({ data: { orgId: s.orgId, userId: s.userId ?? null, kind: s.kind, inputTokens, outputTokens, ok } });
  } catch (e) {
    console.error("AI 사용량 기록 실패:", e instanceof Error ? e.message.slice(0, 200) : e);
  }
}
