// 성장 계획 종료 리포트(기획서 docs/specs/2026-12-09-end-report.md). 서버 전용 계산. 화면은 디자인 확인 뒤.
// (a) leaderEndReport: 리더 본인용, 계획 하나. where { id, orgId, leaderId }로만 찾는다.
// (b) orgEndReport: HR용, 회사 전체 집계. 리더 id·이름·리더별 숫자를 돌려주지 않는다.
//     서로 다른 리더 수가 t(= pulseMin(minRaters), 최소 3) 미만이면 숫자를 가린다(5-1절).
//     읽는 열: Habit(runDay, endedDay, endedAt, endKind, state, active, restartOf, levels, startLevel, leaderId, startedAt)와 PulseRound/Invite/Answer뿐.
//     기록 메모·ABC·지지자·마친 뒤 확인·계약·보상·코칭 대화는 읽지 않는다.
// 두 리포트 모두 저장하지 않고 열 때마다 계산한다. 마친 계획의 실행 기록은 바뀌지 않는다(growth.ts record()는 active 계획만 받음, Q5).
// 순수 계산은 아래 export 함수로 나눠 점검 스크립트(scripts/end-report-check.ts)가 직접 확인한다.
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import * as R from "./growth-rules";
import { PULSE_QUESTIONS, pulseMin, summarize, type RoundRow } from "./pulse";

const DAY = R.DAY;
export const PULSE_WINDOW_DAYS = 14; // 전·후 회차 창(시작·마친 날 ±14일, Q7 운영 값)
export const PULSE_MIN_GAP_DAYS = 28; // 전·후 회차 최소 간격(Q7 운영 값)
export const PULSE_SMALL = 5; // 응답자 5명 미만이면 "해석에 주의" 표시
export const REACH_DAYS = 182; // H2: 실행 시작 뒤 26주
export const MIN_RATE_WEEKS = 2; // 수준별·최근 4주 성공률: 계산 가능한 주가 2개 미만이면 계산하지 않음

/* ───────── 고정 문구(화면이 그대로 쓴다. 문구 최종본은 legal-privacy-security 확인 전) ───────── */

export const LEADER_FOOTER = [
  "육성 전용 · 인사 평가에 쓰지 않습니다.",
  "HR에는 이 리포트가 가지 않아요. HR에는 회사 전체 집계만 갑니다.",
  "숫자가 달라져도 계획 때문이라고 단정할 수 없어요.",
  "Watson & Tharp(2014)의 기법을 바탕으로 Leader Compass가 정한 기준입니다.",
] as const;
export const BASELINE_NOTE = "기준선과 최근 성공률은 같은 방식(했어요 ÷ 했어요+못 했어요)으로 센 값이에요. 관찰할 때는 바꾸려 하지 않고 적었고, 기록하는 것만으로도 행동이 달라질 수 있어 기준선이 높게 나올 수 있어요.";
export const PULSE_NOTES = [
  "같은 응답자끼리 비교한 것이 아니에요.",
  "비교 집단이 없어 계획 때문이라고 단정할 수 없어요. 팀원이 리더의 노력을 알게 된 영향, 시기 영향, 팀원 구성 변화가 섞일 수 있어요.",
  "첫 문항(바꿔 보려는 모습)은 팀원이 시작 안내를 받은 뒤 높아질 수 있어, 행동이 바뀐 증거로 읽지 않아요.",
  "세 문항 평균은 참고 값이에요. 문항별로 읽어 주세요.",
] as const;
export const HR_NOTICES = [
  "이 숫자로 리더를 평가하지 않습니다. 승진·평가·보상 결정에 쓰지 않습니다.",
  "집단이 작을수록 개인이 짐작될 수 있어요.",
  "비교 집단이 없어 원인을 단정할 수 없어요.",
  "중간에 마치거나 다른 행동으로 바꾸는 것은 실패가 아니에요.",
] as const;
export const HR_LABELS = { ACTIVE: "진행 중", GOAL: "기준을 채워 마침", STOP: "중간에 마침", CHANGE: "다른 행동으로 바꿈" } as const;
export const END_PERIODS = ["ALL", "12M", "6M"] as const; // 고정 선택지만(자유 범위 없음, 5-1 4번)
export type EndPeriod = (typeof END_PERIODS)[number];

/* ───────── 공통 계산 ───────── */

const round1 = (x: number) => Math.round(x * 10) / 10;
const pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

// 주수 = ceil(실행 일수 ÷ 7)
export const runWeeksOf = (runDay: number, endedDay: number) => Math.ceil((endedDay - runDay + 1) / 7);

// 중앙값(짝수 개면 가운데 두 값 평균을 올림). 비면 null.
export function medianCeil(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.ceil((s[m - 1] + s[m]) / 2);
}

// 판정일 3일 이상인 주만 합쳐 성공률. 그런 주가 2개 미만이면 null(기록이 적어 계산하지 않음).
export function pooledRate(weeks: { done: number; miss: number; judgedDays: number }[]) {
  const xs = weeks.filter((w) => w.judgedDays >= R.MIN_JUDGED_DAYS);
  if (xs.length < MIN_RATE_WEEKS) return { rate: null as number | null, weeks: xs.length };
  const d = xs.reduce((a, w) => a + w.done, 0), m = xs.reduce((a, w) => a + w.miss, 0);
  return { rate: pctOf(d, d + m), weeks: xs.length };
}

/* ───────── (a) 리더 리포트: 순수 계산 ───────── */

export type LeaderPlanData = {
  id: string;
  newB: string;
  startedAt: number;
  endedAt: number;
  endKind: "GOAL" | "STOP";
  restartOf: string | null;
  baseline: number | null;
  startLevel: number;
  plan: R.PlanInput; // 마칠 때 상태 그대로(state DONE)
  eventLines: { kind: string; week: number | null; day: number; line: string }[]; // createdAt 순
};

export type WeekRow = {
  week: number; phase: "RUN" | "MAINT"; maintNo: number | null; level: number | null;
  judgedDays: number; done: number; miss: number; rate: number | null;
  goal: { kind: string; value: number } | null; judgment: R.Judgment; noRecord: boolean;
};

const goalOf = (t: R.Target | null) => (t ? { kind: t.kind, value: t.value } : null);

// 끝난 주 = 마친 날 기준 7W+1일째 이상인 주. 마친 날이 속한 주는 "마친 주"로 따로(판정 없음).
export function weekRows(p: R.PlanInput, endedDay: number): { rows: WeekRow[]; finalWeek: { week: number; done: number; miss: number; judgedDays: number } | null } {
  const w1 = R.runWeek1(p);
  if (w1 == null) return { rows: [], finalWeek: null };
  const last = R.weekOf(endedDay) - 1;
  const rows: WeekRow[] = [];
  for (let w = w1; w <= last; w++) {
    const j = R.judgeWeek(p, w);
    const maintNo = p.maintDay != null && w > R.weekOf(p.maintDay) ? R.maintWeekNo(p.maintDay, R.weekFirst(w)) : null;
    const any = p.logs.some((l) => l.kind === "RUN" && l.day >= R.weekFirst(w) && l.day <= R.weekLast(w));
    rows.push({
      week: w, phase: maintNo != null ? "MAINT" : "RUN", maintNo, level: j.level,
      judgedDays: j.judgedDays, done: j.done, miss: j.miss, rate: j.judgedDays >= R.MIN_JUDGED_DAYS ? j.rate : null,
      goal: goalOf(j.goal), judgment: j.judgment, noRecord: !any,
    });
  }
  const fw = R.weekOf(endedDay);
  const st = R.weekStat(p.logs, fw);
  return { rows, finalWeek: fw >= w1 ? { week: fw, done: st.done, miss: st.miss, judgedDays: st.judgedDays } : null };
}

export function levelSummaries(p: R.PlanInput, rows: WeekRow[], endedDay: number) {
  return [1, 2, 3].map((level) => {
    const ws = rows.filter((r) => r.level === level);
    const pooled = pooledRate(ws);
    const rowsForLevel = p.targets.filter((t) => t.level === level).length;
    return {
      level,
      applicable: ws.length > 0, // 끝난 주가 없으면 "해당 없음"
      weeks: ws.length,
      met: ws.filter((r) => r.judgment === "MET").length,
      missed: ws.filter((r) => r.judgment === "MISSED").length,
      pending: ws.filter((r) => r.judgment === "PENDING").length,
      rate: pooled.rate, // null이면 "-"(기록이 적어 계산하지 않음)
      fewRecords: ws.length > 0 && pooled.rate == null,
      goal: goalOf(R.targetAt(p.targets, level, endedDay)),
      goalEdits: Math.max(0, rowsForLevel - 1), // 시작 전 1줄 + 시작 뒤 고친 줄
    };
  });
}

// 마지막으로 끝난 주 4개(보류 포함), 성공률은 판정일 3일 이상인 주만.
export function lastWeeks(rows: WeekRow[], n = 4) {
  const xs = rows.slice(-n);
  return { weeks: xs.map((r) => r.week), levels: xs.map((r) => r.level), goals: xs.map((r) => r.goal), count: xs.length, rate: pooledRate(xs).rate };
}

export function baselineView(d: Pick<LeaderPlanData, "restartOf" | "baseline">, p: R.PlanInput) {
  if (d.restartOf) return { status: "PREV" as const, value: d.baseline, scenes: null }; // 이전 계획 값(참고)
  const b = p.obsEndDay != null ? R.baselineOf(p.logs, p.obsEndDay) : null;
  if (d.baseline == null) return { status: "NONE" as const, value: null, scenes: b?.scenes ?? 0 };
  return { status: "VALUE" as const, value: d.baseline, scenes: b?.scenes ?? 0 };
}

const CHANGE_KINDS = ["LEVEL_UP", "LEVEL_STAY", "LEVEL_DOWN", "TARGET_EDIT", "TARGET_LOWER"];
// 수준 변화(A7). 막힘 카드로 고른 TARGET_LOWER·AC_FIX는 같은 날 "고친 줄"이 따로 남으므로(week 없음) 에피소드 행(week 있음)은 세지 않는다.
export function levelChanges(p: R.PlanInput, ev: LeaderPlanData["eventLines"], startLevel: number, endedDay: number) {
  const xs = ev.filter((e) => CHANGE_KINDS.includes(e.kind) && !(e.kind === "TARGET_LOWER" && e.week != null));
  const n = (k: string) => xs.filter((e) => e.kind === k).length;
  return {
    startLevel: p.levels[0]?.level ?? startLevel,
    endLevel: R.levelAt(p.levels, endedDay),
    maxLevel: p.levels.length ? Math.max(...p.levels.map((l) => l.level)) : startLevel,
    up: n("LEVEL_UP"), stay: n("LEVEL_STAY"), down: n("LEVEL_DOWN"), targetEdit: n("TARGET_EDIT"), targetLower: n("TARGET_LOWER"),
    timeline: xs.map((e, i) => ({ i, e })).sort((a, b) => a.e.day - b.e.day || a.i - b.i).map(({ e }) => ({ day: e.day, kind: e.kind, label: R.EVENT_LABEL[e.kind] ?? e.kind, line: e.line })),
  };
}

const BLOCK_KINDS = ["LEVEL_DOWN", "TARGET_LOWER", "AC_FIX"];
// 막힘 에피소드(A8, Q4): 막힘 카드에서 고른 기록 = kind가 셋 중 하나이고 week가 있는 행(growth.ts resolveBlocked만 week를 넣는다).
export function blockEpisodes(p: R.PlanInput, ev: LeaderPlanData["eventLines"], rows: WeekRow[], endedDay: number) {
  const lastEnded = R.weekOf(endedDay) - 1;
  const chosen = ev.filter((e) => BLOCK_KINDS.includes(e.kind) && e.week != null).map((e) => {
    const fw = R.weekOf(e.day) + 1;
    const next = fw <= lastEnded ? (rows.find((r) => r.week === fw)?.judgment ?? R.judgeWeek(p, fw).judgment) : null;
    return { day: e.day, choice: e.kind as "LEVEL_DOWN" | "TARGET_LOWER" | "AC_FIX", label: R.EVENT_LABEL[e.kind], nextWeek: fw, nextJudgment: next as R.Judgment | null }; // null = 아직 없음
  });
  // 마칠 때 막힘 카드가 떠 있었는지: 실행 중에 마친 계획만(유지 단계 중에는 카드가 없음)
  const wasRun = p.maintDay == null;
  const openAtEnd = wasRun && R.blockedCard({ ...p, state: "RUN" }, endedDay) != null;
  return { chosen, unchosenAtEnd: openAtEnd ? 1 : 0, total: chosen.length + (openAtEnd ? 1 : 0) };
}

// 유지 단계 결과(A9). 유지 시작 전에 마친 계획은 null.
export function maintenanceView(p: R.PlanInput, endedDay: number) {
  if (p.maintDay == null) return null;
  const r = R.maintenanceResult(p, endedDay)!;
  const weeks = r.weeks.filter((w) => w.ended).map((w) => ({
    m: w.m, week: w.week, judgedDays: w.judgedDays, done: w.done, miss: w.miss,
    rate: w.judgedDays >= R.MIN_JUDGED_DAYS ? w.rate : null, goal: goalOf(w.goal), judgment: w.judgment,
  }));
  if (r.ended) return { completed: true as const, weeks, met: r.met, judged: r.judged, reached: r.reached, endedInWeek: null };
  return { completed: false as const, weeks, met: null, judged: null, reached: null, endedInWeek: R.maintWeekNo(p.maintDay, endedDay) };
}

export function conclusionLine(b: ReturnType<typeof baselineView>, last: ReturnType<typeof lastWeeks>, endedWeeks: number) {
  if (!endedWeeks) return "끝난 주가 없어 수준별 성공률은 아직 없어요.";
  const head = b.status === "VALUE" ? `기준선 ${b.value}%에서 시작해` : b.status === "PREV" ? (b.value != null ? `이전 계획 기준선 ${b.value}%(참고)에서 다시 시작해` : "이전 계획에서 이어서 다시 시작해") : "기준선 없이 시작해";
  if (last.rate == null) return `${head} 마지막 ${last.count}주는 기록이 적어 성공률을 계산하지 않았어요.`;
  const tail = b.status === "VALUE" ? " 같은 방식으로 센 숫자이고, 계획 때문이라고 단정할 수는 없어요." : " 계획 때문이라고 단정할 수는 없어요.";
  return `${head} 마지막 ${last.count}주는 ${last.rate}%였어요.${tail}`;
}

/* ───────── 팀 펄스 전후 선택(리더·HR 공통, 4절) ───────── */

export type RoundView = { id: string; no: number; sentAt: number; asked: number; done: number; closed: boolean; open: boolean; byQ: (number | null)[] | null; avg: number | null };
export type PulseSide = { status: "OPEN" | "FEW" | "WAITING" | "NONE"; round: RoundView | null };

function pickSide(rounds: RoundView[], center: number, latest: boolean): PulseSide {
  const w = PULSE_WINDOW_DAYS * DAY;
  const inWin = rounds.filter((r) => r.sentAt >= center - w && r.sentAt <= center + w).sort((a, b) => a.sentAt - b.sentAt);
  const open = inWin.filter((r) => r.open);
  if (open.length) return { status: "OPEN", round: latest ? open[open.length - 1] : open[0] };
  if (inWin.some((r) => !r.closed)) return { status: "WAITING", round: null }; // 회차가 끝나면 열림
  const few = inWin.find((r) => r.closed && !r.open);
  return few ? { status: "FEW", round: few } : { status: "NONE", round: null };
}

// 전 = 시작 ±14일 열린 회차 중 가장 이른 것, 후 = 마친 날 ±14일 열린 회차 중 가장 늦은 것. 서로 다르고 28일 이상 떨어져야 비교.
export function pickPrePost(rounds: RoundView[], startMs: number, endMs: number) {
  const pre = pickSide(rounds, startMs, false), post = pickSide(rounds, endMs, true);
  let reason: "OK" | "GAP" | "MASKED" | "WAITING" | "PRE_ONLY" | "POST_ONLY" | "NONE";
  if (pre.status === "OPEN" && post.status === "OPEN") {
    reason = pre.round!.id !== post.round!.id && post.round!.sentAt - pre.round!.sentAt >= PULSE_MIN_GAP_DAYS * DAY ? "OK" : "GAP";
  } else if (pre.status === "FEW" || post.status === "FEW") reason = "MASKED";
  else if (post.status === "WAITING") reason = "WAITING";
  else if (pre.status === "OPEN") reason = "PRE_ONLY";
  else if (post.status === "OPEN") reason = "POST_ONLY";
  else reason = "NONE";
  return { pre, post, reason };
}

const toView = (r: RoundRow, isLatest: boolean, min: number, now: number): RoundView => {
  const v = summarize(r, isLatest, min, now);
  return { id: v.id, no: v.no, sentAt: v.sentAt.getTime(), asked: v.asked, done: v.done, closed: v.closed, open: v.open, byQ: v.byQ, avg: v.avg };
};

// 리더 화면용 한쪽: 열린 회차만 숫자. 응답 t명 미만이면 숫자 없이 가림 표시만.
function leaderSide(s: PulseSide) {
  if (s.status !== "OPEN") return { status: s.status, no: s.round?.no ?? null, sentDate: s.round ? R.kstDate(s.round.sentAt) : null };
  const r = s.round!;
  return { status: s.status, no: r.no, sentDate: R.kstDate(r.sentAt), asked: r.asked, done: r.done, missing: r.asked - r.done, small: r.done < PULSE_SMALL, byQ: r.byQ, avg: r.avg };
}

export function leaderPulseView(rounds: RoundView[], startMs: number, endMs: number, min: number) {
  const pp = pickPrePost(rounds, startMs, endMs);
  const diff = pp.reason === "OK" ? {
    avg: pp.pre.round!.avg != null && pp.post.round!.avg != null ? round1(pp.post.round!.avg - pp.pre.round!.avg) : null,
    byQ: PULSE_QUESTIONS.map((_, i) => { const a = pp.pre.round!.byQ?.[i], b = pp.post.round!.byQ?.[i]; return a != null && b != null ? round1(b - a) : null; }),
  } : null;
  return { min, reason: pp.reason, pre: leaderSide(pp.pre), post: leaderSide(pp.post), diff };
}

/* ───────── 마친 뒤 확인 일정(A11) ───────── */

export type CheckRow = { round: number; dueDay: number; answer: string | null; restartId: string | null };
export function checkSchedule(endKind: string, endedDay: number, startedAt: number, today: number, rows: CheckRow[]) {
  if (endKind !== "GOAL") return { auto: false as const, rows: [] };
  const due = R.checkDueDays(endedDay);
  return {
    auto: true as const,
    rows: due.map((d, i) => {
      const row = rows.find((r) => r.round === i + 1);
      const until = i + 1 < due.length ? due[i + 1] : d + 28;
      const status = row?.answer === "KEEP" ? "KEEP" : row?.answer === "SHAKY" ? "SHAKY" : today < d ? "SCHEDULED" : today < until ? "SHOWING" : "NO_ANSWER";
      return { round: i + 1, weeks: [4, 8, 12][i], dueDay: d, date: R.kstDate(R.dayStartMs(startedAt, d)), status, restartId: row?.answer === "SHAKY" ? row.restartId : null };
    }),
  };
}

/* ───────── (a) 리더 리포트 묶음(순수) ───────── */

export function buildLeaderReport(d: LeaderPlanData, rounds: RoundView[], min: number, checks: CheckRow[], now: number) {
  const p = d.plan, endedDay = p.endedDay!, runDay = p.runDay!;
  const { rows, finalWeek } = weekRows(p, endedDay);
  const base = baselineView(d, p);
  const last = lastWeeks(rows);
  const maint = maintenanceView(p, endedDay);
  const maintWeeks = maint ? maint.weeks.length : 0;
  return {
    asOf: R.kstDate(now),
    head: {
      newB: d.newB, endKind: d.endKind, restart: d.restartOf != null,
      startDate: R.kstDate(R.dayStartMs(d.startedAt, 1)), endDate: R.kstDate(R.dayStartMs(d.startedAt, endedDay)),
      totalDays: endedDay, obsDays: d.restartOf ? 0 : (p.obsEndDay ?? 0), runDays: endedDay - runDay + 1, runWeeks: runWeeksOf(runDay, endedDay), maintWeeks,
    },
    conclusion: conclusionLine(base, last, rows.length),
    baseline: base,
    weeks: rows,
    finalWeek,
    levels: levelSummaries(p, rows, endedDay),
    last4: last,
    levelChanges: levelChanges(p, d.eventLines, d.startLevel, endedDay),
    blocks: blockEpisodes(p, d.eventLines, rows, endedDay),
    maintenance: maint,
    runReturns: d.eventLines.filter((e) => e.kind === "RUN_RETURN").map((e) => ({ day: e.day, line: e.line })),
    pulse: leaderPulseView(rounds, d.startedAt, d.endedAt, min),
    checks: checkSchedule(d.endKind, endedDay, d.startedAt, R.planDay(d.startedAt, now), checks),
  };
}
export type LeaderEndReport = ReturnType<typeof buildLeaderReport>;

/* ───────── (a) 리더 리포트: DB ───────── */

// 리더 본인 + 회사로만 찾는다. 다른 리더·다른 회사·HR id로는 null. GOAL·STOP으로 마친 시작한 계획만(바꿈·이전 방식은 리포트 없음).
export async function leaderEndReport(orgId: string, leaderId: string, habitId: string, now = Date.now()) {
  const h = await db.habit.findFirst({
    where: { id: habitId, orgId, leaderId, leader: { orgId, role: "LEADER" }, state: "DONE", endKind: { in: ["GOAL", "STOP"] }, runDay: { not: null } },
    select: {
      id: true, newB: true, startedAt: true, endedAt: true, endedDay: true, endKind: true, restartOf: true, baseline: true, startLevel: true,
      state: true, mode: true, runDay: true, obsEndDay: true, levels: true, blockFrom: true, stage8From: true, stage8Day: true, maintDay: true,
      logs: { select: { day: true, done: true, miss: true, none: true, kind: true, level: true }, orderBy: { day: "asc" } }, // 기록 메모(note)는 읽지 않음
      targets: { where: { orgId }, select: { level: true, kind: true, value: true, fromDay: true }, orderBy: { createdAt: "asc" } },
      events: { where: { orgId }, select: { kind: true, week: true, day: true, line: true }, orderBy: { createdAt: "asc" } },
      checks: { where: { orgId, leaderId }, select: { round: true, dueDay: true, answer: true, restartId: true } },
    },
  });
  if (!h || h.endedDay == null || h.endedAt == null || h.runDay == null) return null;
  const [org, rs, restarts] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { minRaters: true } }),
    db.pulseRound.findMany({
      where: { orgId, leaderId },
      select: { id: true, no: true, sentAt: true, invites: { select: { submittedAt: true } }, answers: { select: { q: true, value: true } } },
      orderBy: { sentAt: "asc" },
    }),
    db.habit.findMany({ where: { orgId, leaderId, restartOf: h.id }, select: { id: true, startedAt: true } }),
  ]);
  const min = pulseMin(org.minRaters);
  const plan: R.PlanInput = {
    state: h.state, mode: h.mode, runDay: h.runDay, obsEndDay: h.obsEndDay,
    levels: (h.levels as R.LevelMark[] | null) ?? [],
    targets: h.targets.map((t, i) => ({ ...t, seq: i })),
    logs: h.logs, blockFrom: h.blockFrom, stage8From: h.stage8From, stage8Day: h.stage8Day, maintDay: h.maintDay,
    endedDay: h.endedDay, endKind: h.endKind,
    events: h.events.map((e) => ({ kind: e.kind, week: e.week, day: e.day })),
    rewardsTaken: [], rewardMenu: [], // 종료 리포트는 보상을 쓰지 않음
  };
  const rep = buildLeaderReport({
    id: h.id, newB: h.newB, startedAt: h.startedAt.getTime(), endedAt: h.endedAt.getTime(), endKind: h.endKind as "GOAL" | "STOP",
    restartOf: h.restartOf, baseline: h.baseline, startLevel: h.startLevel, plan, eventLines: h.events,
  }, rs.map((r, i) => toView(r, i === rs.length - 1, min, now)), min, h.checks, now);
  // A12: 흔들렸어요 → 다시 시작한 계획(본인 것만)
  const restartMap = new Map(restarts.map((r) => [r.id, R.kstDate(r.startedAt.getTime())]));
  const checks = { ...rep.checks, rows: rep.checks.rows.map((c) => ({ ...c, restartId: c.restartId && restartMap.has(c.restartId) ? c.restartId : null, restartDate: c.restartId ? (restartMap.get(c.restartId) ?? null) : null })) };
  return { ...rep, habitId: h.id, checks, footer: LEADER_FOOTER, baselineNote: BASELINE_NOTE, pulseNotes: PULSE_NOTES };
}

/* ───────── (b) HR 집단 리포트: 순수 계산 ───────── */

export type Masked = { status: "OK"; value: number } | { status: "HIDDEN" | "EMPTY"; value: null };
// 집단 숫자 하나: 서로 다른 리더 수 0이면 EMPTY(0 표시는 화면이 정함), 1~t−1이면 HIDDEN, t 이상이면 OK.
export function mask(value: number, leaders: number, t: number): Masked {
  if (leaders === 0) return { status: "EMPTY", value: null };
  return leaders < t ? { status: "HIDDEN", value: null } : { status: "OK", value };
}

export type PartCell = { key: string; plans: number; leaders: number };
// H1 분할 가림(5-1 1·2번): 리더 1~t−1명인 칸은 가림. 가린 칸이 정확히 1개면 합계로 역산되므로, 보이는 칸(0 제외) 중 가장 작은 칸(같으면 앞쪽)도 가림.
// 0인 칸은 0으로 보인다. 합계는 합계의 리더 수가 t 이상일 때만(0이면 0).
export function maskPartition(cells: PartCell[], totalLeaders: number, totalPlans: number, t: number) {
  const hidden = cells.map((c) => c.leaders > 0 && c.leaders < t);
  if (hidden.filter(Boolean).length === 1) {
    let best = -1;
    cells.forEach((c, i) => { if (!hidden[i] && c.plans > 0 && (best < 0 || c.plans < cells[best].plans)) best = i; });
    if (best >= 0) hidden[best] = true;
  }
  return {
    cells: cells.map((c, i) => ({ key: c.key, value: hidden[i] ? null : c.plans, hidden: hidden[i] })),
    total: totalLeaders === 0 ? 0 : totalLeaders >= t ? totalPlans : null,
    totalHidden: totalLeaders > 0 && totalLeaders < t,
  };
}

export type HrPlan = {
  leaderId: string; startedAt: number; runDay: number; endedDay: number | null; endedAt: number | null;
  endKind: string | null; state: string; active: boolean; levels: R.LevelMark[]; startLevel: number;
};

const leadersOf = (xs: { leaderId: string }[]) => new Set(xs.map((x) => x.leaderId)).size;

export function periodFrom(period: EndPeriod, now: number) {
  if (period === "ALL") return -Infinity;
  const d = new Date(now + R.KST), months = period === "12M" ? 12 : 6;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, d.getUTCDate()) - R.KST;
}

// plans: 같은 회사의 시작한 첫 계획(이전 방식·다시 시작 제외)만 넘긴다.
export function buildOrgEndReport(plans: HrPlan[], pulse: { leaderId: string; startedAt: number; endedAt: number; rounds: RoundView[]; answers: Map<string, { q: number; value: number }[]> }[], t: number, period: EndPeriod, now: number) {
  const from = periodFrom(period, now);
  const ps = plans.filter((p) => p.active || (p.endedAt != null && p.endedAt >= from));

  // H1
  const bucket = (p: HrPlan) => (p.active && (p.state === "RUN" || p.state === "MAINTAIN") ? "ACTIVE" : p.endKind === "GOAL" ? "GOAL" : p.endKind === "STOP" ? "STOP" : p.endKind === "CHANGE" ? "CHANGE" : null);
  const keys = ["ACTIVE", "GOAL", "STOP", "CHANGE"] as const;
  const counted = ps.filter((p) => bucket(p) != null);
  const h1 = maskPartition(keys.map((k) => { const xs = counted.filter((p) => bucket(p) === k); return { key: k, plans: xs.length, leaders: leadersOf(xs) }; }), leadersOf(counted), counted.length, t);

  // H2: 실행 시작 뒤 182일이 지난 계획
  const today = (p: HrPlan) => R.planDay(p.startedAt, now);
  const due = counted.filter((p) => today(p) >= p.runDay + REACH_DAYS);
  const reached = due.filter((p) => p.endKind === "GOAL" && p.endedDay != null && p.endedDay <= p.runDay + REACH_DAYS - 1);
  const h2m = mask(pctOf(reached.length, due.length) ?? 0, leadersOf(due), t);
  const h2 = { ...h2m, pendingExists: counted.some((p) => today(p) < p.runDay + REACH_DAYS) }; // 개수는 보이지 않음

  // H3: 마치기까지 주 중앙값
  const ended = counted.filter((p) => (p.endKind === "GOAL" || p.endKind === "STOP") && p.endedDay != null);
  const goal = ended.filter((p) => p.endKind === "GOAL");
  const med = (xs: HrPlan[]) => mask(medianCeil(xs.map((p) => runWeeksOf(p.runDay, p.endedDay!))) ?? 0, leadersOf(xs), t);
  const h3 = { goal: med(goal), ended: med(ended), ongoingExists: counted.some((p) => bucket(p) === "ACTIVE") };

  // H4: 시작 수준 1인 H2 분모 중 수준 3에 한 번이라도 올라선 비율
  const lv1 = due.filter((p) => (p.levels[0]?.level ?? p.startLevel) === 1 && p.startLevel !== 3);
  const up3 = lv1.filter((p) => p.levels.some((l) => l.level === 3));
  const h4 = mask(pctOf(up3.length, lv1.length) ?? 0, leadersOf(lv1), t);

  // H5: 마친 첫 계획의 팀 펄스 전후(응답 단위 합산)
  const pre: { q: number; value: number }[] = [], post: { q: number; value: number }[] = [];
  const used = new Set<string>(), who = new Set<string>();
  let preN = 0, postN = 0, waiting = false;
  for (const x of pulse.filter((x) => x.endedAt >= from)) {
    const pp = pickPrePost(x.rounds, x.startedAt, x.endedAt);
    if (pp.reason !== "OK") { if (pp.pre.status === "OPEN") waiting = true; continue; }
    const a = pp.pre.round!, b = pp.post.round!;
    if (used.has(a.id) || used.has(b.id)) continue; // 같은 회차는 한 번만
    used.add(a.id); used.add(b.id); who.add(x.leaderId);
    pre.push(...(x.answers.get(a.id) ?? [])); post.push(...(x.answers.get(b.id) ?? []));
    preN += a.done; postN += b.done;
  }
  const avg = (xs: { value: number }[]) => (xs.length ? round1(xs.reduce((s, v) => s + v.value, 0) / xs.length) : null);
  const side = (xs: { q: number; value: number }[]) => ({ avg: avg(xs), byQ: PULSE_QUESTIONS.map((_, i) => avg(xs.filter((v) => v.q === i + 1))) });
  const h5open = who.size >= t;
  const h5 = h5open ? (() => {
    const a = side(pre), b = side(post);
    return {
      status: "OK" as const, leaders: who.size, preN, postN, pre: a, post: b, waiting,
      diff: { avg: a.avg != null && b.avg != null ? round1(b.avg - a.avg) : null, byQ: a.byQ.map((v, i) => (v != null && b.byQ[i] != null ? round1(b.byQ[i]! - v) : null)) },
    };
  })() : { status: who.size === 0 ? ("EMPTY" as const) : ("HIDDEN" as const), waiting };

  return { asOf: R.kstDate(now), period, periods: END_PERIODS, t, smallGroupWarning: true, notices: HR_NOTICES, labels: HR_LABELS, plans: h1, reach26: h2, medianWeeks: h3, level3: h4, pulse: h5 };
}
export type OrgEndReport = ReturnType<typeof buildOrgEndReport>;

/* ───────── (b) HR 집단 리포트: DB ───────── */

export async function orgEndReport(orgId: string, period: EndPeriod = "ALL", now = Date.now()) {
  if (!END_PERIODS.includes(period)) period = "ALL";
  const leader = { orgId, role: "LEADER" } satisfies Prisma.UserWhereInput;
  const [org, habits, rounds] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { minRaters: true } }),
    db.habit.findMany({
      where: { orgId, leader, restartOf: null, runDay: { not: null }, state: { not: "LEGACY" } },
      select: { leaderId: true, startedAt: true, runDay: true, endedDay: true, endedAt: true, endKind: true, state: true, active: true, levels: true, startLevel: true },
    }),
    db.pulseRound.findMany({
      where: { orgId, leader },
      select: { id: true, leaderId: true, no: true, sentAt: true, invites: { select: { submittedAt: true } }, answers: { select: { q: true, value: true } } },
      orderBy: { sentAt: "asc" },
    }),
  ]);
  const t = pulseMin(org.minRaters);
  const plans: HrPlan[] = habits.map((h) => ({
    leaderId: h.leaderId, startedAt: h.startedAt.getTime(), runDay: h.runDay!, endedDay: h.endedDay, endedAt: h.endedAt?.getTime() ?? null,
    endKind: h.endKind, state: h.state, active: h.active, levels: (h.levels as R.LevelMark[] | null) ?? [], startLevel: h.startLevel,
  }));
  const byLeader = new Map<string, typeof rounds>();
  for (const r of rounds) byLeader.set(r.leaderId, [...(byLeader.get(r.leaderId) ?? []), r]);
  const answers = new Map(rounds.map((r) => [r.id, r.answers]));
  const views = new Map([...byLeader].map(([id, rs]) => [id, rs.map((r, i) => toView(r, i === rs.length - 1, t, now))]));
  const pulse = plans
    .filter((p) => (p.endKind === "GOAL" || p.endKind === "STOP") && p.endedAt != null)
    .map((p) => ({ leaderId: p.leaderId, startedAt: p.startedAt, endedAt: p.endedAt!, rounds: views.get(p.leaderId) ?? [], answers }));
  return buildOrgEndReport(plans, pulse, t, period, now);
}
