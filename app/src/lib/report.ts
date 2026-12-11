import { db } from "./db";
import { dayStartMs } from "./growth-rules";

// HR 성과 리포트. 집단 단위만 계산한다.
// - 기록 메모(note), 코칭 대화, 팀원 개별 응답은 읽지 않는다.
// - 성장 계획에서는 과제 이름(newB), 시작 시각, 진행 여부, 기록 날짜·했어요 수·못 했어요 수·구분만 읽는다(기획서 6-1, 8장).
//   주간 성공률은 실행(유지 포함)·이전 방식 기록의 횟수로 센다. 관찰 기록은 넣지 않는다. "최근 7일 기록"은 구분 없이 기록 여부만.
// - 한 주에 기록한 리더가 MIN_GROUP명 미만이면 그 주 성공률은 가린다(개인이 드러나지 않게).
export const MIN_GROUP = 3;
export const WEEKS = 12;

const KST = 9 * 36e5;
const DAY = 864e5;

// 한국 시간 기준 월요일 0시(UTC ms)
export function weekStart(t: number) {
  const d = new Date(t + KST);
  const dow = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow) - KST;
}

export type Week = { start: number; label: string; s: number; f: number; leaders: number; rate: number | null; hidden: boolean };

export async function orgReport(orgId: string, now = Date.now()) {
  const [leaders, habits, surveys] = await Promise.all([
    db.user.findMany({ where: { orgId, role: "LEADER" }, select: { id: true, name: true, passwordHash: true, consentAt: true }, orderBy: { name: "asc" } }),
    db.habit.findMany({
      where: { orgId, leader: { orgId, role: "LEADER" } },
      select: { leaderId: true, newB: true, startedAt: true, active: true, state: true, logs: { select: { day: true, done: true, miss: true, kind: true } } },
    }),
    db.survey.findMany({
      where: { orgId, status: { in: ["LIVE", "CLOSED"] } },
      select: { id: true, title: true, status: true, createdAt: true, targets: { select: { selfDoneAt: true, raters: { select: { submittedAt: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const total = leaders.length;
  const accepted = leaders.filter((l) => l.passwordHash).length;
  const consented = leaders.filter((l) => l.consentAt).length;
  const started = new Set(habits.map((h) => h.leaderId)).size;

  // 기록을 주 단위로 모은다. 기록 날짜 = 시작일 + (day − 1)일(이전 방식은 예전 규칙: 시작 시각 + (day − 1) × 24시간)
  const thisWeek = weekStart(now);
  const starts = Array.from({ length: WEEKS }, (_, i) => thisWeek - (WEEKS - 1 - i) * 7 * DAY);
  const bucket = new Map(starts.map((w) => [w, { s: 0, f: 0, who: new Set<string>() }]));
  const recentFrom = now - 7 * DAY;
  const recentDays = new Map<string, number>(); // 리더별 최근 7일 기록 일수(상황 없음·관찰 포함)
  const at = (h: (typeof habits)[number], day: number) => dayStartMs(h.startedAt, day, h.state === "LEGACY");
  const counted = (k: string) => k === "RUN" || k === "LEGACY";
  for (const h of habits) {
    for (const l of h.logs) {
      const t = at(h, l.day);
      if (h.active && t >= recentFrom) recentDays.set(h.leaderId, (recentDays.get(h.leaderId) ?? 0) + 1);
      if (!counted(l.kind) || l.done + l.miss === 0) continue;
      const b = bucket.get(weekStart(t));
      if (!b) continue;
      b.s += l.done; b.f += l.miss;
      b.who.add(h.leaderId);
    }
  }
  const weeks: Week[] = starts.map((w) => {
    const b = bucket.get(w)!;
    const d = new Date(w + KST);
    const hidden = b.who.size > 0 && b.who.size < MIN_GROUP;
    const n = b.s + b.f;
    return { start: w, label: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, s: b.s, f: b.f, leaders: b.who.size, hidden, rate: n && !hidden ? Math.round((b.s / n) * 100) : null };
  });

  // 최근 4주 합산(그 기간에 기록한 리더가 MIN_GROUP명 이상일 때만)
  const last4 = weeks.slice(-4);
  const who4 = new Set<string>();
  let s4 = 0, f4 = 0;
  for (const h of habits) for (const l of h.logs) {
    const t = at(h, l.day);
    if (!counted(l.kind) || l.done + l.miss === 0 || t < last4[0].start) continue;
    s4 += l.done; f4 += l.miss;
    who4.add(h.leaderId);
  }
  const rate4 = who4.size >= MIN_GROUP && s4 + f4 ? Math.round((s4 / (s4 + f4)) * 100) : null;

  // 리더별: 과제 이름과 최근 7일 기록 여부만
  const activeBy = new Map(habits.filter((h) => h.active).map((h) => [h.leaderId, h.newB]));
  const rows = leaders.map((l) => ({ id: l.id, name: l.name, habit: activeBy.get(l.id) ?? null, days: recentDays.get(l.id) ?? 0 }));

  const surveyRows = surveys.map((sv) => {
    const raters = sv.targets.flatMap((t) => t.raters);
    return {
      id: sv.id, title: sv.title, status: sv.status,
      raters: raters.length, rated: raters.filter((r) => r.submittedAt).length,
      targets: sv.targets.length, selfDone: sv.targets.filter((t) => t.selfDoneAt).length,
    };
  });
  const rTotal = surveyRows.reduce((a, r) => a + r.raters, 0), rDone = surveyRows.reduce((a, r) => a + r.rated, 0);

  return {
    total, accepted, consented, started, recording: rows.filter((r) => r.habit && r.days > 0).length,
    weeks, rate4, leaders4: who4.size, rows, surveyRows, rTotal, rDone,
  };
}

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
