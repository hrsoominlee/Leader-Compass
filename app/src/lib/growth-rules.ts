// 성장 계획 규칙(순수 함수, DB·시계 없음). 기획서 docs/specs/2026-12-09-growth-plan-8steps.md 2판 4장.
// 숫자 기준(7일·5건·21일, 판정일 3일, 2주, 4주, 70% 추천 등)은 책의 숫자가 아니라 Leader Compass가 정한 기준이다(기획서 0장 7번).
// 날짜: 모두 한국 시간 달력 날짜. "N일째" = (오늘 − 시작일) + 1. "W주차" = 7W−6 ~ 7W일째.

export const KST = 9 * 36e5;
export const DAY = 864e5;

export const OBS_MIN_DAYS = 7;
export const OBS_MIN_SCENES = 5;
export const OBS_MAX_DAYS = 21;
export const MIN_JUDGED_DAYS = 3;
export const MAINT_WEEKS = 4;
export const CHECK_OFFSETS = [28, 56, 84];
export const DEFAULT_PLAN_DAYS = 90; // 기본 계획 기간(표시용). 90일째에 일어나는 일은 없다.

export type Mode = "day" | "count";
export type LogKind = "OBS" | "RUN" | "LEGACY";
export type State = "OBSERVE" | "PLAN" | "RUN" | "MAINTAIN" | "DONE" | "CHANGED" | "LEGACY";
export const ACTIVE_STATES: State[] = ["OBSERVE", "PLAN", "RUN", "MAINTAIN", "LEGACY"];
export type Level = 1 | 2 | 3;
export type TargetKind = "pct" | "count";
export type Judgment = "MET" | "MISSED" | "PENDING";

export type DayLog = { day: number; done: number; miss: number; none: boolean; kind: LogKind | string; level: number | null };
export type Target = { level: number; kind: TargetKind | string; value: number; fromDay: number; seq: number };
export type LevelMark = { day: number; level: number };
export type Goal = { kind: TargetKind; value: number };

/* ───────── 날짜 ───────── */

// 한국 날짜 번호(1970-01-01 KST = 0)
export const kstDayIndex = (ms: number) => Math.floor((ms + KST) / DAY);
// 시작 시각으로부터 오늘이 몇 일째인지. 이전 방식(LEGACY) 계획은 예전 규칙(24시간 단위)을 그대로 쓴다(기존 기록의 day와 맞추려고).
export function planDay(startedAt: Date | number, now: Date | number, legacy = false) {
  const s = +startedAt, n = +now;
  return legacy ? Math.floor((n - s) / DAY) + 1 : kstDayIndex(n) - kstDayIndex(s) + 1;
}
// N일째의 한국 0시(UTC ms). 이전 방식은 시작 시각 + (N−1)×24시간.
export function dayStartMs(startedAt: Date | number, day: number, legacy = false) {
  const s = +startedAt;
  return legacy ? s + (day - 1) * DAY : (kstDayIndex(s) + day - 1) * DAY - KST;
}
export const weekOf = (day: number) => Math.ceil(day / 7);
export const weekFirst = (w: number) => 7 * w - 6;
export const weekLast = (w: number) => 7 * w;
export const weekEnded = (w: number, today: number) => today >= 7 * w + 1;
// 한국 날짜 "YYYY-MM-DD"
export function kstDate(ms: number) {
  const d = new Date(ms + KST);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
export const kstDow = (ms: number) => new Date(ms + KST).getUTCDay(); // 0 일 ~ 6 토

/* ───────── 하루 기록 ───────── */

export const isJudgedDay = (l: Pick<DayLog, "done" | "miss">) => l.done + l.miss > 0;

// 기록할 수 있는 날: 오늘과 어제만(1일째 이전은 없음)
export const canRecordDay = (day: number, today: number) => day >= 1 && (day === today || day === today - 1);

// 기록의 구분: 실행 시작일(runDay) 이후 날짜면 실행, 아니면 관찰. 이전 방식 계획은 이전 방식.
export function logKindFor(day: number, runDay: number | null, legacy = false): LogKind {
  if (legacy) return "LEGACY";
  return runDay != null && day >= runDay ? "RUN" : "OBS";
}

export type LogOp = "done" | "miss" | "none" | "done-1" | "miss-1";
// 버튼 하나를 누른 뒤의 하루 기록. 일 기록은 셋 중 하나, 횟수 기록은 +1/−1과 "오늘은 상황 없었어요"(횟수가 있으면 꺼짐).
// 바뀌지 않으면 null(예: 횟수가 있는 날 상황 없음, 0에서 −1).
export function applyLogOp(mode: Mode | string, cur: { done: number; miss: number; none: boolean } | null, op: LogOp) {
  const c = cur ?? { done: 0, miss: 0, none: false };
  if (mode === "day") {
    if (op === "done") return { done: 1, miss: 0, none: false };
    if (op === "miss") return { done: 0, miss: 1, none: false };
    if (op === "none") return { done: 0, miss: 0, none: true };
    return null;
  }
  if (op === "done") return { done: c.done + 1, miss: c.miss, none: false };
  if (op === "miss") return { done: c.done, miss: c.miss + 1, none: false };
  if (op === "done-1") return c.done > 0 ? { done: c.done - 1, miss: c.miss, none: false } : null;
  if (op === "miss-1") return c.miss > 0 ? { done: c.done, miss: c.miss - 1, none: false } : null;
  if (op === "none") return c.done + c.miss > 0 ? null : { done: 0, miss: 0, none: true };
  return null;
}

// 지금 화면(일 기록 3버튼)이 쓰는 한 글자 상태. s 했어요 / f 못 했어요 / n 상황 없었어요
export function dayStatus(l: { done: number; miss: number; none: boolean } | null | undefined): "s" | "f" | "n" | null {
  if (!l) return null;
  if (l.done > 0 && l.done >= l.miss) return "s";
  if (l.miss > 0) return "f";
  return l.none ? "n" : null;
}

/* ───────── 관찰 끝·기준선 (결정 1) ───────── */

// 관찰 기록의 판정 장면 수(1일째 ~ upTo일째)
export const scenes = (logs: DayLog[], upTo = Infinity) =>
  logs.filter((l) => l.kind === "OBS" && l.day >= 1 && l.day <= upTo).reduce((a, l) => a + l.done + l.miss, 0);

// 관찰 끝 날 E. 오늘(today)에 "어제까지"만 보고 정한다: 7일째 이상인 날 중 1일째부터 그날까지 장면이 처음 5건 이상이 된 날, 21일째까지 못 채우면 21일째.
// 아직 정할 수 없으면 null(3단계 잠김).
export function observationEnd(logs: DayLog[], today: number): number | null {
  const last = Math.min(today - 1, OBS_MAX_DAYS);
  for (let d = OBS_MIN_DAYS; d <= last; d++) if (scenes(logs, d) >= OBS_MIN_SCENES) return d;
  return today - 1 >= OBS_MAX_DAYS ? OBS_MAX_DAYS : null;
}

// 기준선 = 관찰 1일째 ~ E의 새 행동 ÷ 판정 장면, 반올림. 장면 0이면 null(기준선 없음).
export function baselineOf(logs: DayLog[], end: number) {
  const xs = logs.filter((l) => l.kind === "OBS" && l.day >= 1 && l.day <= end);
  const a = xs.reduce((s, l) => s + l.done, 0), n = xs.reduce((s, l) => s + l.done + l.miss, 0);
  return { scenes: n, done: a, miss: n - a, baseline: n ? Math.round((a / n) * 100) : null };
}

/* ───────── 목표 추천·검사 (결정 3) ───────── */

const roundTo = (x: number, step: number) => Math.round(x / step) * step;

// 앱 추천값. G1 = 기준선+10을 10 단위 반올림(기준선 0·없음이면 한 주 1번), G2 = (G1+70)/2를 5 단위(G1이 횟수면 0%로 봄), G3 = 70%.
// G1이 70% 이상이면 G1·G2 모두 70%. 기준선 70% 이상이면 high(4단계 안내와 "수준 3부터 시작" 선택).
export function recommendTargets(baseline: number | null): { goals: [Goal, Goal, Goal]; high: boolean } {
  const g3: Goal = { kind: "pct", value: 70 };
  if (baseline == null || baseline <= 0) return { goals: [{ kind: "count", value: 1 }, { kind: "pct", value: roundTo(70 / 2, 5) }, g3], high: false };
  const g1 = roundTo(baseline + 10, 10);
  if (g1 >= 70) return { goals: [{ ...g3 }, { ...g3 }, g3], high: baseline >= 70 };
  return { goals: [{ kind: "pct", value: g1 }, { kind: "pct", value: roundTo((g1 + 70) / 2, 5) }, g3], high: false };
}

// 리더가 고친 목표 검사. 하한 규칙 없음(수준끼리 비교하지 않음).
export function validateGoal(g: { kind: string; value: number }, mode: Mode | string): string | null {
  if (!Number.isInteger(g.value)) return "숫자로 적어 주세요.";
  if (g.kind === "pct") return g.value >= 5 && g.value <= 100 && g.value % 5 === 0 ? null : "성공률은 5 단위로 5~100%예요.";
  if (g.kind === "count") {
    const max = mode === "count" ? 99 : 7;
    return g.value >= 1 && g.value <= max ? null : `횟수는 1~${max}번이에요.`;
  }
  return "목표 종류를 골라 주세요.";
}

// 목표 a가 b보다 낮은지(막힘 카드 "목표 낮추기", 계획 수정 기록 "목표 낮춤" 판단). 종류가 다르면 비교할 수 없어 낮춤으로 보지 않는다(목표 고침).
export function isLowerGoal(a: { kind: string; value: number }, b: { kind: string; value: number }) {
  return a.kind === b.kind && a.value < b.value;
}

export const goalText = (g: { kind: string; value: number }) => (g.kind === "pct" ? `주간 성공률 ${g.value}% 이상` : `한 주에 했어요 ${g.value}번 이상`);
export const goalShort = (g: { kind: string; value: number }) => (g.kind === "pct" ? `${g.value}%` : `${g.value}번`);

/* ───────── 수준·목표 이력 ───────── */

export function levelAt(levels: LevelMark[], day: number): number | null {
  let lv: number | null = null, at = -Infinity;
  for (const m of levels) if (m.day <= day && m.day >= at) { lv = m.level; at = m.day; }
  return lv;
}
export const currentLevel = (levels: LevelMark[]) => (levels.length ? levels[levels.length - 1].level : null);

// 그 수준에 day일째 기준으로 걸려 있던 목표: fromDay ≤ day 중 가장 최근(같은 날이면 나중에 저장한 것)
export function targetAt(targets: Target[], level: number, day: number): Target | null {
  let best: Target | null = null;
  for (const t of targets) {
    if (t.level !== level || t.fromDay > day) continue;
    if (!best || t.fromDay > best.fromDay || (t.fromDay === best.fromDay && t.seq > best.seq)) best = t;
  }
  return best;
}

/* ───────── 한 주의 판정 ───────── */

export type WeekStat = { week: number; done: number; miss: number; judgedDays: number; rate: number | null; allLevel3: boolean; levels: number[] };

// W주차 실행 기록 합(관찰 기록은 넣지 않음)
export function weekStat(logs: DayLog[], w: number): WeekStat {
  const xs = logs.filter((l) => l.kind === "RUN" && l.day >= weekFirst(w) && l.day <= weekLast(w));
  const done = xs.reduce((a, l) => a + l.done, 0), miss = xs.reduce((a, l) => a + l.miss, 0);
  const judged = xs.filter(isJudgedDay);
  return {
    week: w, done, miss, judgedDays: judged.length,
    rate: done + miss ? Math.round((done / (done + miss)) * 100) : null,
    allLevel3: xs.every((l) => l.level === 3),
    levels: [...new Set(xs.map((l) => l.level ?? 0))],
  };
}

// 성공률 목표: 판정일 3일 이상이고 성공률 ≥ 목표면 충족, 3일 이상이고 미만이면 미달, 3일 미만이면 보류.
// 횟수 목표: 했어요 수 ≥ n이면 판정일과 관계없이 충족, 아니면 3일 이상 미달 / 미만 보류.
export function judge(st: Pick<WeekStat, "done" | "miss" | "judgedDays">, goal: { kind: string; value: number } | null): Judgment {
  if (!goal) return "PENDING";
  if (goal.kind === "count") {
    if (st.done >= goal.value) return "MET";
    return st.judgedDays >= MIN_JUDGED_DAYS ? "MISSED" : "PENDING";
  }
  if (st.judgedDays < MIN_JUDGED_DAYS) return "PENDING";
  const rate = st.done + st.miss ? (st.done / (st.done + st.miss)) * 100 : 0;
  return Math.round(rate) >= goal.value ? "MET" : "MISSED";
}

/* ───────── 계획 전체 계산 ───────── */

export type PlanInput = {
  state: State | string;
  mode: Mode | string;
  runDay: number | null;
  obsEndDay: number | null;
  levels: LevelMark[];
  targets: Target[];
  logs: DayLog[];
  blockFrom: number | null;
  stage8From: number | null;
  stage8Day: number | null;
  maintDay: number | null;
  endedDay: number | null;
  endKind: string | null;
  events: { kind: string; week: number | null; day: number }[];
  rewardsTaken: { week: number; points: number }[];
  rewardMenu: RewardItem[];
};

// 보상 메뉴 한 줄. 종류는 고르지 않아도 된다(예전 줄은 종류 없음). GIFT 나에게 주는 작은 선물, ENJOY 즐기는 일을 목표 뒤로 미루기.
export const REWARD_KINDS = ["GIFT", "ENJOY"] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];
export type RewardItem = { points: number; label: string; kind?: RewardKind };
export const isRewardKind = (k: unknown): k is RewardKind => typeof k === "string" && (REWARD_KINDS as readonly string[]).includes(k);

// 스스로 칭찬 한 줄: 일반 글자만(제어 문자·꺾쇠 제거), 공백 정리, 40자 이내. 넘으면 null(저장하지 않고 안내).
export const PRAISE_MAX = 40;
export function cleanPraise(x: unknown): string | null {
  const t = String(x ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().replace(/\s+/g, " ");
  return [...t].length > PRAISE_MAX ? null : t;
}

export type JudgedWeek = WeekStat & { level: number | null; goal: Target | null; judgment: Judgment };

export const runWeek1 = (p: Pick<PlanInput, "runDay">) => (p.runDay == null ? null : weekOf(p.runDay));

// 실행 주차 W의 판정(그 주 마지막 날 기준 수준·목표)
export function judgeWeek(p: Pick<PlanInput, "levels" | "targets" | "logs">, w: number): JudgedWeek {
  const st = weekStat(p.logs, w);
  const level = levelAt(p.levels, weekLast(w));
  const goal = level == null ? null : targetAt(p.targets, level, weekLast(w));
  return { ...st, level, goal, judgment: judge(st, goal) };
}

// 끝난 실행 주(실행 1주차 ~ 지난주). 계획을 마쳤으면 마친 날이 속한 주까지.
export function endedRunWeeks(p: PlanInput, today: number): JudgedWeek[] {
  const w1 = runWeek1(p);
  if (w1 == null) return [];
  let last = weekOf(today) - 1;
  if (p.endedDay != null) last = Math.min(last, weekOf(p.endedDay));
  const out: JudgedWeek[] = [];
  for (let w = w1; w <= last; w++) out.push(judgeWeek(p, w));
  return out;
}

// 유지 단계 주차: 유지 시작일이 속한 주가 0주, 다음 주가 1주
export const maintWeekNo = (maintDay: number, day: number) => weekOf(day) - weekOf(maintDay);
export const maintWeek = (maintDay: number, m: number) => weekOf(maintDay) + m;

// 올리기 카드(결정 4): 가장 최근 끝난 주가 충족, 지금 수준 3 미만, 그 주에 대한 선택(올리기/한 주 더)이 아직 없음. 실행 중에만.
export function levelUpCard(p: PlanInput, today: number) {
  if (p.state !== "RUN") return null;
  const w1 = runWeek1(p);
  const w = weekOf(today) - 1;
  if (w1 == null || w < w1) return null;
  const lv = currentLevel(p.levels);
  if (lv == null || lv >= 3) return null;
  if (p.events.some((e) => (e.kind === "LEVEL_UP" || e.kind === "LEVEL_STAY") && e.week === w)) return null;
  const j = judgeWeek(p, w);
  if (j.judgment !== "MET") return null;
  return { week: w, level: lv, shown: j.goal?.kind === "count" ? `${j.done}번` : `${j.rate}%` };
}

// 막힘 카드(결정 5): 셈 기준 주부터 끝난 주를 볼 때 보류 주를 건너뛰고, 가장 최근 판정된 두 주가 모두 미달.
// (가장 최근 판정 주가 충족이면 카드 없음 → 올리기 카드와 같은 주에 함께 뜨지 않는다.) 유지 단계 중에는 없음.
export function blockedCard(p: PlanInput, today: number) {
  if (p.state !== "RUN") return null;
  const w1 = runWeek1(p);
  if (w1 == null) return null;
  const from = Math.max(w1, p.blockFrom ?? w1);
  const judged: JudgedWeek[] = [];
  for (let w = from; w <= weekOf(today) - 1; w++) {
    const j = judgeWeek(p, w);
    if (j.judgment !== "PENDING") judged.push(j);
  }
  const n = judged.length;
  if (n < 2 || judged[n - 1].judgment !== "MISSED" || judged[n - 2].judgment !== "MISSED") return null;
  const lv = currentLevel(p.levels) ?? 1;
  return { weeks: [judged[n - 2].week, judged[n - 1].week], level: lv, choices: lv > 1 ? (["LEVEL_DOWN", "AC_FIX"] as const) : (["TARGET_LOWER", "AC_FIX"] as const) };
}

// 8단계 열림(결정 10): 연이은 끝난 두 주가 모두 충족 + 판정일 3일 이상 + 그 주 실행 기록이 모두 수준 3. 보류 주는 연속을 끊는다.
// from: 이 주부터 센다(처음에는 실행 1주차, "실행으로 돌아가기" 뒤에는 돌아간 주). 처음 만족한 두 주와 열린 날을 돌려준다.
export function stage8Eligible(p: PlanInput, today: number, from?: number | null) {
  const w1 = runWeek1(p);
  if (w1 == null) return null;
  const start = Math.max(w1, from ?? w1);
  let prev: JudgedWeek | null = null;
  for (let w = start; w <= weekOf(today) - 1; w++) {
    const j = judgeWeek(p, w);
    const good = j.judgment === "MET" && j.judgedDays >= MIN_JUDGED_DAYS && j.allLevel3;
    if (good && prev) return { weeks: [prev, j] as [JudgedWeek, JudgedWeek], openDay: weekLast(w) + 1 };
    prev = good ? j : null;
  }
  return null;
}

// 유지 단계 시작 카드: 실행 중이고, (돌아간 뒤를 포함해) 지금 셈에서 2주 연속 충족을 채웠고, "실행 계속"을 고르지 않았을 때
export function maintenanceOffer(p: PlanInput, today: number) {
  if (p.state !== "RUN") return null;
  const el = stage8Eligible(p, today, p.stage8From);
  if (!el) return null;
  const dismissed = p.events.some((e) => e.kind === "RUN_CONTINUE" && e.day >= el.openDay);
  return { ...el, card: !dismissed };
}

// 유지 끝 판정: 유지 4주차가 끝난 다음 날부터. 판정된 주 2개 이상이고 충족 ÷ 판정 ≥ 3/4면 "목표 도달로 마치기".
export function maintenanceResult(p: PlanInput, today: number) {
  if (p.maintDay == null) return null;
  const weeks = Array.from({ length: MAINT_WEEKS }, (_, i) => {
    const w = maintWeek(p.maintDay!, i + 1);
    const j = judgeWeek(p, w);
    return { m: i + 1, ...j, judgment: weekEnded(w, today) ? j.judgment : ("PENDING" as Judgment), ended: weekEnded(w, today) };
  });
  const ended = weekEnded(maintWeek(p.maintDay, MAINT_WEEKS), today);
  const met = weeks.filter((w) => w.judgment === "MET").length;
  const judged = weeks.filter((w) => w.judgment !== "PENDING").length;
  return { weeks, ended, met, judged, reached: ended && judged >= 2 && met * 4 >= judged * 3 };
}

// 포인트: 실행 기록 했어요 합 − 받은 보상 점수 합. 화면에는 0 아래로 보이지 않음.
export function points(p: Pick<PlanInput, "logs" | "rewardsTaken">) {
  const earned = p.logs.filter((l) => l.kind === "RUN").reduce((a, l) => a + l.done, 0);
  const spent = p.rewardsTaken.reduce((a, r) => a + r.points, 0);
  return { earned, spent, available: Math.max(0, earned - spent) };
}

// 보상 받기(결정 6): 지난주(끝난 실행 주)가 충족이면 이번 주 7일 동안 1번. 유지 단계는 유지 2·4주차만.
// 유지 4주차 다음 주는 계획을 마쳤어도 받을 수 있다.
export function rewardWindow(p: PlanInput, today: number) {
  const w1 = runWeek1(p);
  const w = weekOf(today) - 1;
  const no = (reason: "NOT_MET" | "NONE" | "TAKEN" | "MAINT_SKIP") => ({ open: false as const, week: w, reason });
  if (w1 == null || w < w1) return no("NONE");
  const inMaint = p.maintDay != null && weekOf(p.maintDay) <= w && (p.state === "MAINTAIN" || p.state === "DONE");
  const m = inMaint ? maintWeekNo(p.maintDay!, weekFirst(w)) : null;
  if (p.state === "DONE") {
    if (!(m === MAINT_WEEKS && p.endedDay != null && p.endedDay >= weekFirst(w))) return no("NONE");
  } else if (p.state !== "RUN" && p.state !== "MAINTAIN") return no("NONE");
  if (m != null && m !== 2 && m !== 4) return no("MAINT_SKIP");
  if (p.rewardsTaken.some((r) => r.week === w)) return no("TAKEN");
  const j = judgeWeek(p, w);
  if (j.judgment !== "MET") return no("NOT_MET");
  const avail = points(p).available;
  return { open: true as const, week: w, reason: null, choices: p.rewardMenu.filter((r) => r.points <= avail) };
}

// 이번 주 진행(포인트 카드 "이번 주 목표까지 {n}번" / "이번 주 {x}% · 목표 {y}%")
export function thisWeekProgress(p: PlanInput, today: number) {
  const w = weekOf(today);
  const st = weekStat(p.logs, w);
  const lv = currentLevel(p.levels);
  const goal = lv == null ? null : targetAt(p.targets, lv, today);
  return { ...st, goal, left: goal?.kind === "count" ? Math.max(0, goal.value - st.done) : null };
}

/* ───────── 단계 표시 ───────── */

export type StepState = "done" | "now" | "open" | "locked";
export type PlanFacts = {
  state: string; obsEndDay: number | null; patternAt: unknown; planAt: unknown; runDay: number | null;
  relapseCount: number; stage8Day: number | null; maintDay: number | null;
};

// 8칸 단계 표시와 "지금" 단계(기획서 4-3). 이전 방식 계획은 단계 표시가 없다(null).
export function steps(f: PlanFacts): { steps: StepState[]; now: number } | null {
  if (f.state === "LEGACY") return null;
  const started = f.runDay != null;
  const doneArr = [
    true,
    f.obsEndDay != null,
    !!f.patternAt,
    !!f.planAt,
    started,
    f.state === "DONE",
    f.relapseCount > 0,
    f.state === "DONE",
  ];
  const openArr = [true, true, f.obsEndDay != null, !!f.patternAt, !!f.planAt, started, started, f.stage8Day != null];
  let now: number;
  if (f.state === "OBSERVE") now = 2;
  else if (!started) now = !f.patternAt ? 3 : !f.planAt ? 4 : 5;
  else if (f.state === "MAINTAIN") now = 8;
  else if (f.state === "DONE") now = 8;
  else now = 6; // 실행 중. 8단계가 열렸지만 유지 전이어도 6(맨 위 유지 단계 카드)
  return {
    now,
    steps: doneArr.map((d, i) => (i + 1 === now ? "now" : d ? "done" : openArr[i] ? "open" : "locked")),
  };
}

/* ───────── 마친 뒤 확인 (결정 11) ───────── */

// 목표 도달로 마친 계획만. 확인일 = 마친 날 + 28·56·84일. 확인일 이후 첫 방문에 카드, 다음 확인일(마지막은 +28일)이 오면 사라짐.
export function checkDueDays(endedDay: number) {
  return CHECK_OFFSETS.map((o) => endedDay + o);
}
export function activeCheck(endedDay: number, endKind: string | null, today: number, answered: Record<number, boolean>) {
  if (endKind !== "GOAL") return null;
  const due = checkDueDays(endedDay);
  for (let i = 0; i < due.length; i++) {
    const until = i + 1 < due.length ? due[i + 1] : due[i] + 28;
    if (today >= due[i] && today < until) return answered[i + 1] ? null : { round: i + 1, dueDay: due[i] };
  }
  return null;
}

/* ───────── 알림 보낼 목록 (결정 9) ───────── */

export type CueTime = { dow: number; time: string };
export type ReminderSettings = { cueOn: boolean; dayEndOn: boolean; dayEndTime: string };
export type Reminder = { kind: "CUE" | "DAY_END"; at: number; text: string };

const hm = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
};
export const validTime = (t: string) => hm(t) != null;

// 그날(dayMs = 그날 한국 0시 UTC ms) 리더 본인에게 보낼 알림. 문구에 연습 수준·목표·성공률을 넣지 않는다.
// - 상황 직전: 실행 중(관찰·계획 중·유지 단계 제외)에만, 상황 시각 10분 전.
// - 하루 끝: 관찰·계획 중·실행 매일, 유지 단계는 월·수·금. 그날 기록(상황 없음 포함)이 있으면 없음.
export function remindersFor(
  plan: { state: string; situation: string; newB: string; selfTalk: string; cueTimes: CueTime[] },
  set: ReminderSettings, dayMs: number, hasLog: boolean,
): Reminder[] {
  const out: Reminder[] = [];
  const dow = kstDow(dayMs);
  if (set.cueOn && plan.state === "RUN") {
    for (const c of plan.cueTimes.slice(0, 3)) {
      const t = hm(c.time);
      if (c.dow !== dow || t == null) continue;
      const text = `오늘 ${plan.situation || "그 상황"}에서 할 행동: ${plan.newB}` + (plan.selfTalk ? `\n그 순간 나에게 할 말: ${plan.selfTalk}` : "");
      out.push({ kind: "CUE", at: dayMs + Math.max(0, t - 10) * 6e4, text });
    }
  }
  const dayEndStates = ["OBSERVE", "PLAN", "RUN", "MAINTAIN"];
  if (set.dayEndOn && !hasLog && dayEndStates.includes(plan.state) && (plan.state !== "MAINTAIN" || [1, 3, 5].includes(dow))) {
    const t = hm(set.dayEndTime) ?? 18 * 60;
    out.push({ kind: "DAY_END", at: dayMs + t * 6e4, text: `오늘 ${plan.newB} 기록을 남겨 주세요.` });
  }
  return out;
}

/* ───────── 지지자 주간 메일 (결정 8, 법무 초안) ───────── */

// 이름 칸: 일반 텍스트, 주소(http, www, @ 포함 낱말) 제거, 20자
export function cleanName(s: string) {
  return s.replace(/[<>]/g, "").split(/\s+/).filter((w) => !/https?:|www\.|@|[a-z0-9-]+\.[a-z]{2,}/i.test(w)).join(" ").trim().slice(0, 20);
}

// 보낼 주: 리더 주차 W가 끝나고 이틀째(7W+2일째) 09:00 이후. 실행·유지 기간의 끝난 주만, 이미 보낸 주 다음부터, 수락한 날 다음 주부터.
// 하루 한 번 작업이 하루 이상 밀려도 가장 최근 한 주만 보낸다.
export function supporterWeekDue(p: { state: string; runDay: number | null }, today: number, hourKst: number, lastSentWeek: number | null, acceptedDay: number | null) {
  if (p.state !== "RUN" && p.state !== "MAINTAIN") return null;
  if (p.runDay == null || acceptedDay == null) return null;
  // 보낼 때가 지난 가장 최근 주: 7W+2일째 9시 이후면 W
  const w = Math.floor((today - (hourKst >= 9 ? 2 : 3)) / 7);
  if (w < 1 || w < weekOf(p.runDay)) return null;
  if (lastSentWeek != null && w <= lastSentWeek) return null;
  if (weekFirst(w) <= acceptedDay) return null; // 받기를 누른 다음 주부터
  return w;
}

// 주간 메일 본문(고정 문안 + 값 세 개). 과제 이름·상황·ABC·계약·포인트·연습 수준·목표·충족 여부·회사 이름을 넣지 않는다.
export function supporterWeeklyMail(v: { supporterName: string; leaderName: string; week: number; rate: number | null; pending: boolean }) {
  const s = cleanName(v.supporterName) || "받는 분", l = cleanName(v.leaderName);
  const line = v.pending || v.rate == null ? `${l}님의 ${v.week}주차는 판정할 기록이 적었어요.` : `${l}님의 ${v.week}주차 성공률은 ${v.rate}%예요.`;
  return {
    subject: `${l}님의 ${v.week}주차 소식`,
    text: `${s}님, 안녕하세요.\n\n${line}\n\n응원은 ${l}님께 직접 전해 주세요. 이 메일에 답장하셔도 전달되지 않아요.`,
  };
}

/* ───────── 계약서 ───────── */

const md = (ms: number) => { const d = new Date(ms + KST); return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };

export function contractText(v: {
  leaderName: string; startedAt: Date | number; runDay: number; situation: string; newB: string;
  goals: Goal[]; rewardLabel: string; selfTalk: string; supporter: { name: string; role: string; mailOn: boolean } | null;
}) {
  const runStart = dayStartMs(v.startedAt, v.runDay), planEnd = dayStartMs(v.startedAt, DEFAULT_PLAN_DAYS);
  const lines = [
    `나 ${v.leaderName}은(는) ${md(runStart)}부터 ${v.situation || "정한 상황"}에서 "${v.newB}"을(를) 하겠습니다. 기준을 채우면 마칩니다: 연습 수준 3에서 2주 연속 목표를 채우면 유지 단계 4주를 거쳐 마칩니다. 기본 계획 기간은 ${md(planEnd)}까지입니다.`,
    `그 장면이 있을 때마다 기록합니다. 했어요 1번에 1점, 주간 목표를 채운 주에 점수로 "${v.rewardLabel}"을(를) 나에게 줍니다.`,
    `수준별 목표: ${v.goals.map((g, i) => `${i + 1} ${goalShort(g)}`).join(" · ")}.`,
    `${v.selfTalk ? `그 순간 나에게 할 말: ${v.selfTalk}. ` : ""}목표에 못 미친 주는 나를 탓하지 않고 계획을 고칩니다. 2주 연속 못 미치면 수준을 낮추거나 계기·결과를 고칩니다.`,
  ];
  if (v.supporter?.name) lines.push(`지지자 ${v.supporter.name}${v.supporter.role ? `: ${v.supporter.role}` : ""}.${v.supporter.mailOn ? ` 매주 지난주 성공률을 ${v.supporter.name}님께 보냅니다.` : ""}`);
  return lines.join("\n");
}

export const contractChangeLine = (dateMs: number, line: string) => `${kstDate(dateMs)} 변경: ${line}`;

/* ───────── 계획 수정 기록 ───────── */

export const EVENT_LABEL: Record<string, string> = {
  LEVEL_UP: "수준 올림", LEVEL_STAY: "한 주 더", LEVEL_DOWN: "수준 낮춤", TARGET_EDIT: "목표 고침", TARGET_LOWER: "목표 낮춤",
  AC_FIX: "계기·결과 고침", PLAN_EDIT: "계획 고침", MAINT_START: "유지 시작", RUN_CONTINUE: "실행 계속", RUN_RETURN: "실행으로 돌아감",
  SUPPORTER_ON: "지지자 메일 켬", SUPPORTER_OFF: "지지자 메일 끔",
};

/* ───────── 패턴(3단계)과 칩 ───────── */

const norm = (s: string) => s.trim().replace(/\s+/g, " ");

// 같은 문장끼리 묶어 많은 순(같으면 최근 순). 리더 본인 기록 문장만 들어온다.
export function topSentences(xs: string[], n = 3) {
  const m = new Map<string, { text: string; count: number; last: number }>();
  xs.forEach((x, i) => {
    const k = norm(x);
    if (!k) return;
    const e = m.get(k) ?? { text: k, count: 0, last: -1 };
    e.count++; e.last = i;
    m.set(k, e);
  });
  return [...m.values()].sort((a, b) => b.count - a.count || b.last - a.last).slice(0, n).map(({ text, count }) => ({ text, count }));
}

export type AbcRow = { kind: string; when: string; a: string; b: string; c: string };
// 내 패턴: 관찰 기록 ABC의 A·B·C 많은 순 3개와 때(오전·오후·저녁) 건수
export function patternSummary(abcs: AbcRow[]) {
  const obs = abcs.filter((x) => x.kind === "OBS");
  return {
    n: obs.length,
    a: topSentences(obs.map((x) => x.a)), b: topSentences(obs.map((x) => x.b)), c: topSentences(obs.map((x) => x.c)),
    when: { am: obs.filter((x) => x.when === "am").length, pm: obs.filter((x) => x.when === "pm").length, eve: obs.filter((x) => x.when === "eve").length },
  };
}

// ABC 칸 아래 빠른 선택 칩: 이 리더가 같은 칸에 쓴 문장만, 자주 쓴 순 최대 3개(오래된 것부터 들어온 목록)
export const chipsFor = (abcs: AbcRow[], field: "a" | "b" | "c") => topSentences(abcs.map((x) => x[field])).map((x) => x.text);
