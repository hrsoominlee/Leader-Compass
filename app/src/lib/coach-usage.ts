// HR "AI 코칭 > 사용량"(기획 docs/specs/2026-12-16-hr-admin-feedback.md 3절 U).
// 질문 수 = 리더가 보낸 메시지(ChatMessage role "me") 개수. chatGate와 같은 셈이라 리더 앱 "남은 질문 수"와 맞는다.
// 대화 내용(text)은 읽지 않는다(select에 넣지 않음, scripts/bank-check.ts가 확인). AiUsage는 쓰지 않는다(재시도·실패 호출이 섞여 질문 수와 다름).
// 리더 육성 지원용. 순위·등급·"우수" 같은 표시를 만들지 않는다.
import { db } from "./db";
import { CHAT_RETENTION_DAYS } from "./retention";

export const USAGE_NOTE = "리더 육성 지원용입니다. 많이 쓴 것이 좋은 리더라는 뜻이 아니며 평가에 쓰지 않습니다.";
export const USAGE_MAX_MONTHS = 12; // 대화 보관 365일(CHAT_RETENTION_DAYS)이라 최근 12개월까지

const KST = 9 * 3600_000;
type Ym = { y: number; m: number }; // m: 0~11
const kstYm = (d: Date): Ym => { const k = new Date(d.getTime() + KST); return { y: k.getUTCFullYear(), m: k.getUTCMonth() }; };
const addM = (a: Ym, n: number): Ym => { const t = a.y * 12 + a.m + n; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; };
const startOf = (a: Ym) => new Date(Date.UTC(a.y, a.m, 1) - KST); // 한국 시간 1일 0시
const ymKey = (a: Ym) => `${a.y}-${String(a.m + 1).padStart(2, "0")}`;
const ymLabel = (a: Ym) => `${a.y}년 ${a.m + 1}월`;
export const kstDate = (d: Date) => new Date(d.getTime() + KST).toISOString().slice(0, 10); // "2026-12-15"

export type UsagePeriod = { key: string; label: string; from: Date; to: Date };
export type PeriodOption = { key: string; label: string };

// 기간 고르기 목록: 이번 달, 지난 달, 최근 3개월, 그리고 최근 12개월의 달("2026-11")
export function usagePeriodOptions(now = new Date()): PeriodOption[] {
  const cur = kstYm(now);
  const months = Array.from({ length: USAGE_MAX_MONTHS }, (_, i) => addM(cur, -i)).map((a) => ({ key: ymKey(a), label: ymLabel(a) }));
  return [{ key: "this", label: "이번 달" }, { key: "last", label: "지난 달" }, { key: "3m", label: "최근 3개월" }, ...months];
}

// sel: "this" | "last" | "3m" | "YYYY-MM"(최근 12개월 안). 모르는 값이면 이번 달.
export function usagePeriod(sel: string | undefined, now = new Date()): UsagePeriod {
  const cur = kstYm(now);
  if (sel === "last") { const a = addM(cur, -1); return { key: "last", label: `지난 달(${ymLabel(a)})`, from: startOf(a), to: startOf(cur) }; }
  if (sel === "3m") { const a = addM(cur, -2); return { key: "3m", label: `최근 3개월(${ymLabel(a)} ~ ${ymLabel(cur)})`, from: startOf(a), to: startOf(addM(cur, 1)) }; }
  const m = sel?.match(/^(\d{4})-(\d{2})$/);
  if (m) {
    const a = { y: Number(m[1]), m: Number(m[2]) - 1 };
    const back = (cur.y * 12 + cur.m) - (a.y * 12 + a.m);
    if (a.m >= 0 && a.m < 12 && back >= 0 && back < USAGE_MAX_MONTHS) return { key: ymKey(a), label: ymLabel(a), from: startOf(a), to: startOf(addM(a, 1)) };
  }
  return { key: "this", label: `이번 달(${ymLabel(cur)})`, from: startOf(cur), to: startOf(addM(cur, 1)) };
}

export type UsageRow = { leaderId: string; name: string; title: string; questions: number; days: number; lastDate: string | null };
export type CoachUsage = {
  period: UsagePeriod;
  rows: UsageRow[];
  total: { leaders: number; usedLeaders: number; questions: number; days: number };
  note: string;
  retentionDays: number;
};

// sort: "name"(기본, 이름순) | "questions"(질문 수 많은 순, 같으면 이름순). 순위 번호는 만들지 않는다.
export async function coachUsage(orgId: string, sel?: string, sort: "name" | "questions" = "name", now = new Date()): Promise<CoachUsage> {
  const period = usagePeriod(sel, now);
  const [leaders, msgs] = await Promise.all([
    db.user.findMany({ where: { orgId, role: "LEADER" }, select: { id: true, name: true, title: true } }),
    db.chatMessage.findMany({
      where: { role: "me", leader: { orgId, role: "LEADER" }, createdAt: { gte: period.from, lt: period.to } },
      select: { leaderId: true, createdAt: true },
    }),
  ]);
  const by = new Map<string, { n: number; days: Set<string>; last: Date | null }>();
  const allDays = new Set<string>();
  for (const m of msgs) {
    const e = by.get(m.leaderId) ?? { n: 0, days: new Set<string>(), last: null };
    e.n++;
    const d = kstDate(m.createdAt);
    e.days.add(d);
    allDays.add(d);
    if (!e.last || m.createdAt > e.last) e.last = m.createdAt;
    by.set(m.leaderId, e);
  }
  const rows: UsageRow[] = leaders.map((l) => {
    const e = by.get(l.id);
    return { leaderId: l.id, name: l.name, title: l.title, questions: e?.n ?? 0, days: e?.days.size ?? 0, lastDate: e?.last ? kstDate(e.last) : null };
  });
  const byName = (a: UsageRow, b: UsageRow) => a.name.localeCompare(b.name, "ko") || a.leaderId.localeCompare(b.leaderId);
  rows.sort(sort === "questions" ? (a, b) => b.questions - a.questions || byName(a, b) : byName);
  return {
    period, rows,
    total: { leaders: rows.length, usedLeaders: rows.filter((r) => r.questions > 0).length, questions: msgs.length, days: allDays.size },
    note: USAGE_NOTE,
    retentionDays: CHAT_RETENTION_DAYS,
  };
}
