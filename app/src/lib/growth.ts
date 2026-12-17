// 성장 계획 저장·조회(서버 전용). 규칙 계산은 growth-rules.ts(순수 함수)에 있고, 여기서는 DB에서 읽어 넘기고 결과를 저장한다.
// - 모든 조회·수정은 로그인한 리더 본인 + 회사(orgId)로 거른다: where { id, orgId, leaderId }.
// - 서버 액션(app/me/grow-actions.ts)은 requireConsentedLeader 뒤 이 함수들을 부른다. 점검 스크립트(scripts/growth-check.ts)도 같은 함수를 부른다.
// - HR 쪽에서는 이 파일을 쓰지 않는다(HR은 lib/report.ts만).
import type { Prisma } from "@prisma/client";
import { getSuggestion, isSuggestionId } from "./grow-suggest";
import { db } from "./db";
import * as R from "./growth-rules";
import { endSupporter } from "./supporter";

export type Who = { id: string; orgId: string; name: string };
export type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string; field?: string };
const fail = (error: string, field?: string) => ({ ok: false as const, error, field });

const txt = (s: unknown, n = 300) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, n);
const list = (xs: unknown, n = 10, len = 200) => (Array.isArray(xs) ? xs : []).map((x) => txt(x, len)).filter(Boolean).slice(0, n);

const FULL = {
  logs: { orderBy: { day: "asc" } },
  targets: { orderBy: { createdAt: "asc" } },
  events: { orderBy: { createdAt: "asc" } },
  rewards: true,
} satisfies Prisma.HabitInclude;
export type FullPlan = Prisma.HabitGetPayload<{ include: typeof FULL }>;

export const isLegacy = (h: { state: string }) => h.state === "LEGACY";
export const todayOf = (h: { startedAt: Date; state: string }, now: number) => R.planDay(h.startedAt, now, isLegacy(h));
const levelsOf = (h: { levels: Prisma.JsonValue }) => (h.levels as R.LevelMark[] | null) ?? [];
const menuOf = (h: { rewardMenu: Prisma.JsonValue }) => (h.rewardMenu as R.RewardItem[] | null) ?? [];
const cuesOf = (h: { cueTimes: Prisma.JsonValue }) => (h.cueTimes as R.CueTime[] | null) ?? [];
const changesOf = (h: { contractChanges: Prisma.JsonValue }) => (h.contractChanges as { day: number; date: string; line: string }[] | null) ?? [];

export function toInput(h: FullPlan): R.PlanInput {
  return {
    state: h.state, mode: h.mode, runDay: h.runDay, obsEndDay: h.obsEndDay,
    levels: levelsOf(h),
    targets: h.targets.map((t, i) => ({ level: t.level, kind: t.kind, value: t.value, fromDay: t.fromDay, seq: i })),
    logs: h.logs.map((l) => ({ day: l.day, done: l.done, miss: l.miss, none: l.none, kind: l.kind, level: l.level })),
    blockFrom: h.blockFrom, stage8From: h.stage8From, stage8Day: h.stage8Day, maintDay: h.maintDay,
    endedDay: h.endedDay, endKind: h.endKind,
    events: h.events.map((e) => ({ kind: e.kind, week: e.week, day: e.day })),
    rewardsTaken: h.rewards.map((r) => ({ week: r.week, points: r.points })),
    rewardMenu: menuOf(h),
  };
}

// 진행 중 계획(리더당 하나). 관찰 끝·8단계 열림처럼 "한 번 정하면 고정"인 값을 먼저 저장한다.
export async function activePlan(who: Who, now = Date.now()) {
  const h = await db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true }, include: FULL, orderBy: { startedAt: "desc" } });
  return h ? refresh(h, now) : null;
}
async function planById(who: Who, habitId: string, now: number) {
  const h = await db.habit.findFirst({ where: { id: habitId, orgId: who.orgId, leaderId: who.id }, include: FULL });
  return h ? refresh(h, now) : null;
}
async function target(who: Who, habitId: string | undefined, now: number) {
  return habitId ? planById(who, habitId, now) : activePlan(who, now);
}

async function refresh(h: FullPlan, now: number): Promise<FullPlan> {
  const today = todayOf(h, now);
  const inp = toInput(h);
  if (h.state === "OBSERVE") {
    const E = R.observationEnd(inp.logs, today);
    if (E != null) {
      const b = R.baselineOf(inp.logs, E);
      // 한 번만(obsEndDay가 빈 때만) 저장한다. 이후 들어오는 관찰 기록은 기준선을 바꾸지 않는다.
      await db.habit.updateMany({ where: { id: h.id, orgId: h.orgId, obsEndDay: null }, data: { obsEndDay: E, baseline: b.baseline, state: "PLAN" } });
      return reload(h);
    }
  }
  if (h.state === "RUN" && h.stage8Day == null) {
    const el = R.stage8Eligible(inp, today, null);
    if (el) {
      await db.habit.updateMany({ where: { id: h.id, orgId: h.orgId, stage8Day: null }, data: { stage8Day: el.openDay } });
      return reload(h);
    }
  }
  return h;
}
const reload = (h: { id: string; orgId: string }) => db.habit.findFirstOrThrow({ where: { id: h.id, orgId: h.orgId }, include: FULL });

async function addEvent(h: { id: string; orgId: string; leaderId: string }, day: number, kind: string, line: string, week: number | null = null) {
  await db.habitEvent.create({ data: { orgId: h.orgId, leaderId: h.leaderId, habitId: h.id, day, kind, week, line } });
}
// 시작 뒤 고친 줄을 계약서 아래에 덧붙인다(다시 서명 없음)
async function addChangeLines(h: FullPlan, now: number, lines: string[]) {
  if (!lines.length || h.runDay == null) return;
  const day = todayOf(h, now), date = R.kstDate(now);
  const next = [...changesOf(h), ...lines.map((line) => ({ day, date, line: R.contractChangeLine(now, line) }))];
  await db.habit.update({ where: { id: h.id }, data: { contractChanges: next } });
  h.contractChanges = next;
}

/* ───────── 1단계: 목표 확정하고 관찰 시작 ───────── */

export type GoalInput = {
  oldB: string; newB: string; metric: string; situation: string; mode: string;
  cueTimes?: R.CueTime[]; gains?: string[]; losses?: string[]; reminder?: string; origin?: string; basis?: string;
};
const VAGUE = /^(더\s*)?(잘\s*하기|노력\s*하기|소통\s*하기|잘하기|노력하기|소통하기|신경\s*쓰기|열심히\s*하기)\.?$/;
// "잘하기, 노력하기, 소통하기"처럼 행동이 보이지 않는 말만 있으면 막지 않고 힌트만
export const vagueHint = (s: string) => VAGUE.test(s.trim()) || s.trim().split(/[,\s]+/).every((w) => /^(잘|노력|소통|신경|열심히)/.test(w));

function cleanGoal(g: GoalInput) {
  const cueTimes = (Array.isArray(g.cueTimes) ? g.cueTimes : [])
    .filter((c) => Number.isInteger(c?.dow) && c.dow >= 0 && c.dow <= 6 && R.validTime(String(c.time ?? "")))
    .slice(0, 3).map((c) => ({ dow: c.dow, time: String(c.time).trim() }));
  return {
    oldB: txt(g.oldB), newB: txt(g.newB), metric: txt(g.metric), situation: txt(g.situation),
    cueTimes, gains: list(g.gains), losses: list(g.losses), reminder: txt(g.reminder), origin: txt(g.origin, 60), basis: txt(g.basis, 400),
  };
}
function checkGoal(c: ReturnType<typeof cleanGoal>) {
  if (!c.situation) return fail("어떤 상황인지 적어 주세요.", "situation");
  if (!c.newB) return fail("새 행동을 적어 주세요.", "newB");
  if (!c.oldB) return fail("대신할 예전 행동을 적어 주세요.", "oldB");
  if (!c.metric) return fail("했어요/못 했어요를 가를 기록 기준을 적어 주세요.", "metric");
  return null;
}

export async function confirmGoal(who: Who, g: GoalInput, now = Date.now()): Promise<Res<{ id: string; hint: boolean }>> {
  const c = cleanGoal(g);
  // AI 제안(origin = 제안 id)에서 시작하면 근거는 서버 캐시에서 다시 찾는다(보낸 basis를 믿지 않음). 캐시가 바뀌어 못 찾으면 근거를 비운다.
  if (isSuggestionId(c.origin)) c.basis = (await getSuggestion(who, c.origin))?.basis ?? "";
  else if (c.origin !== "custom") { c.origin = "custom"; c.basis = ""; }
  const bad = checkGoal(c);
  if (bad) return bad;
  if (g.mode !== "day" && g.mode !== "count") return fail("이 상황이 얼마나 자주 오는지 골라 주세요.", "mode");
  if (await db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true }, select: { id: true } })) return fail("진행 중인 계획이 있어요. 한 번에 하나씩 할 수 있어요.");
  const h = await db.habit.create({ data: { orgId: who.orgId, leaderId: who.id, ...c, mode: g.mode, state: "OBSERVE", active: true, startedAt: new Date(now) } });
  await db.reminderSetting.upsert({ where: { leaderId: who.id }, create: { orgId: who.orgId, leaderId: who.id }, update: {} });
  return { ok: true, id: h.id, hint: vagueHint(c.newB) };
}

// 1단계 고치기. 기록 방식은 바꿀 수 없다. 시작 뒤에 고치면 계약서 아래 변경 줄과 계획 수정 기록.
export async function editGoal(who: Who, habitId: string | undefined, g: Omit<GoalInput, "mode">, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("고칠 계획이 없어요.");
  const c = cleanGoal({ ...g, mode: h.mode });
  const bad = checkGoal(c);
  if (bad) return bad;
  const LABEL: Record<string, string> = { situation: "상황", newB: "새 행동", oldB: "예전 행동", metric: "기록 기준", reminder: "떠올릴 장치" };
  const lines = Object.entries(LABEL).filter(([k]) => (h as Record<string, unknown>)[k] !== (c as Record<string, unknown>)[k]).map(([k, l]) => `${l}: ${(c as unknown as Record<string, string>)[k]}`);
  await db.habit.update({ where: { id: h.id }, data: { situation: c.situation, newB: c.newB, oldB: c.oldB, metric: c.metric, cueTimes: c.cueTimes, gains: c.gains, losses: c.losses, reminder: c.reminder } });
  if (h.runDay != null && lines.length) {
    await addChangeLines(h, now, lines);
    await addEvent(h, todayOf(h, now), "PLAN_EDIT", `${todayOf(h, now)}일째 · ${lines.join(" / ")}`);
  }
  return { ok: true };
}

/* ───────── 하루 기록 (관찰·실행·이전 방식) ───────── */

export async function record(who: Who, a: { habitId?: string; which?: "today" | "yesterday"; op: R.LogOp; note?: string }, now = Date.now()): Promise<Res<{ day: number; done: number; miss: number; none: boolean; kind: string; points: number | null; gained: number; praise: string | null }>> {
  const h = await target(who, a.habitId, now);
  if (!h || !h.active) return fail("기록할 계획이 없어요.");
  const today = todayOf(h, now);
  const day = a.which === "yesterday" ? today - 1 : today;
  if (!R.canRecordDay(day, today)) return fail("오늘과 어제만 기록할 수 있어요.");
  const kind = R.logKindFor(day, h.runDay, isLegacy(h));
  const level = kind === "RUN" ? R.levelAt(levelsOf(h), day) : null;
  const cur = h.logs.find((l) => l.day === day) ?? null;
  const next = R.applyLogOp(isLegacy(h) ? "day" : h.mode, cur, a.op);
  if (!next) return fail("지금은 누를 수 없어요.");
  const note = a.note != null ? { note: txt(a.note, 500) } : {};
  await db.habitLog.upsert({
    where: { habitId_day: { habitId: h.id, day } },
    create: { habitId: h.id, day, ...next, kind, level, ...note },
    update: { ...next, kind, level, ...note },
  });
  // 그날 하루 끝 알림은 취소(상황 없었어요 포함, 기록이 있으면 보내지 않음)
  const d0 = R.dayStartMs(h.startedAt, day, isLegacy(h));
  await db.reminderItem.updateMany({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id, kind: "DAY_END", status: "HELD", at: { gte: new Date(d0), lt: new Date(d0 + R.DAY) } }, data: { status: "CANCELED" } });
  const gained = kind === "RUN" ? next.done - (cur?.done ?? 0) : 0;
  const after = kind === "RUN" ? R.points(toInput(await reload(h))).available : null;
  // 실행 중 했어요(+1)를 누른 때만 스스로 칭찬 한 줄을 돌려준다(화면 토스트용, 비면 null → 기본 문구). 리더 본인 응답에만 실린다.
  const praise = kind === "RUN" && gained > 0 && h.selfPraise ? h.selfPraise : null;
  return { ok: true, day, ...next, kind, points: after, gained, praise };
}

/* ───────── ABC 장면 기록 ───────── */

export type AbcInput = { habitId?: string; which?: "today" | "yesterday"; when: string; a: string; b: string; c: string; later?: string; nextChange?: string };
export async function addAbc(who: Who, x: AbcInput, now = Date.now()): Promise<Res<{ id: string; emotionOnly: boolean }>> {
  const h = await target(who, x.habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("기록할 계획이 없어요.");
  const today = todayOf(h, now);
  const day = x.which === "yesterday" ? today - 1 : today;
  if (!R.canRecordDay(day, today)) return fail("오늘과 어제만 기록할 수 있어요.");
  if (!["am", "pm", "eve"].includes(x.when)) return fail("언제였는지 골라 주세요.", "when");
  const a = txt(x.a), b = txt(x.b), c = txt(x.c);
  if (!a) return fail("무엇이 계기였는지 적어 주세요.", "a");
  if (!b) return fail("실제로 무엇을 했는지 적어 주세요.", "b");
  if (!c) return fail("바로 뒤에 무슨 일이 있었는지 적어 주세요.", "c");
  const nextChange = ["A", "C"].includes(String(x.nextChange)) ? String(x.nextChange) : "";
  const r = await db.habitAbc.create({ data: { orgId: who.orgId, leaderId: who.id, habitId: h.id, day, kind: R.logKindFor(day, h.runDay) === "RUN" ? "RUN" : "OBS", when: x.when, a, b, c, later: txt(x.later), nextChange } });
  // A 칸에 감정만 적었는지(힌트, 막지 않음)
  const emotionOnly = a.length <= 12 && /(답답|화나|짜증|불안|속상|억울|초조|서운)/.test(a);
  return { ok: true, id: r.id, emotionOnly };
}

export async function abcList(who: Who, habitId?: string, now = Date.now()) {
  const h = await target(who, habitId, now);
  if (!h) return null;
  const rows = await db.habitAbc.findMany({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id }, orderBy: { createdAt: "asc" } });
  return {
    rows: [...rows].reverse(),
    chips: { a: R.chipsFor(rows, "a"), b: R.chipsFor(rows, "b"), c: R.chipsFor(rows, "c") },
    pattern: R.patternSummary(rows),
  };
}

/* ───────── 3단계: 패턴 확정 ───────── */

export type PatternInput = { habitId?: string; a: string; b: string; c: string; chain: string[]; breakAt: number; breakAction: string };
export async function confirmPattern(who: Who, x: PatternInput, now = Date.now()): Promise<Res> {
  const h = await target(who, x.habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("계획이 없어요.");
  if (h.obsEndDay == null) return fail("관찰이 끝나면 열립니다.");
  const a = txt(x.a), b = txt(x.b), c = txt(x.c), chain = list(x.chain, 6), act = txt(x.breakAction);
  if (!a || !b || !c) return fail("대표 계기·행동·바로 생긴 일을 골라 주세요.");
  if (chain.length < 3) return fail("행동 사슬 고리를 3개 이상 적어 주세요.", "chain");
  if (!Number.isInteger(x.breakAt) || x.breakAt < 0 || x.breakAt >= chain.length) return fail("끊을 고리를 골라 주세요.", "breakAt");
  if (!act) return fail("그 고리에서 대신 할 행동을 적어 주세요.", "breakAction");
  await db.habit.update({ where: { id: h.id }, data: { patternA: a, patternB: b, patternC: c, chain, breakAt: x.breakAt, breakAction: act, patternAt: new Date(now) } });
  if (h.runDay != null) {
    const line = `패턴: ${a} → ${b} → ${c}, 끊을 고리 "${chain[x.breakAt]}"에서 ${act}`;
    await addChangeLines(h, now, [line]);
    await addEvent(h, todayOf(h, now), "PLAN_EDIT", `${todayOf(h, now)}일째 · ${line}`);
  }
  return { ok: true };
}

/* ───────── 4단계: 계획 세우기, 목표 고치기 ───────── */

export type PlanStepInput = {
  habitId?: string;
  cues: string[]; selfTalk?: string; incompatible: boolean; breakAction: string; rehearsal?: string;
  level1Sits: string[]; level2Sits?: string[];
  goals: { kind: string; value: number }[];
  rewardMenu: { points: number; label: string; kind?: string | null }[];
  selfPraise?: string;
  favorite?: string; teamResult?: string; startLevel?: number;
};

// 종류(kind)는 비어 있으면 넣지 않는다. 알 수 없는 종류는 badKind로 표시해 저장을 막는다.
function cleanMenu(xs: unknown) {
  return (Array.isArray(xs) ? xs : []).map((r) => {
    const k = r?.kind == null || r?.kind === "" ? null : r.kind;
    const item: R.RewardItem & { badKind?: true } = { points: Math.trunc(Number(r?.points)), label: txt(r?.label, 60) };
    if (R.isRewardKind(k)) item.kind = k;
    else if (k != null) item.badKind = true;
    return item;
  }).filter((r) => r.label).slice(0, 10);
}

// 목표 이력 쓰기. 시작 전에는 3줄을 새로 쓰고, 시작 뒤에는 바뀐 수준만 오늘부터 적용하는 줄을 더한다.
async function writeGoals(h: FullPlan, goals: R.Goal[], now: number) {
  const today = todayOf(h, now);
  const rec = R.recommendTargets(h.baseline).goals;
  const row = (lv: number, g: R.Goal) => ({ orgId: h.orgId, leaderId: h.leaderId, habitId: h.id, level: lv, kind: g.kind, value: g.value, fromDay: today, recommended: g.kind === rec[lv - 1].kind && g.value === rec[lv - 1].value, recKind: rec[lv - 1].kind, recValue: rec[lv - 1].value });
  if (h.runDay == null) {
    await db.$transaction([db.habitTarget.deleteMany({ where: { habitId: h.id, orgId: h.orgId } }), db.habitTarget.createMany({ data: goals.map((g, i) => row(i + 1, g)) })]);
    return [];
  }
  const inp = toInput(h);
  const changed: { level: number; from: R.Target | null; to: R.Goal; lower: boolean }[] = [];
  for (let lv = 1; lv <= 3; lv++) {
    const cur = R.targetAt(inp.targets, lv, today);
    const g = goals[lv - 1];
    if (cur && cur.kind === g.kind && cur.value === g.value) continue;
    changed.push({ level: lv, from: cur, to: g, lower: !!cur && R.isLowerGoal(g, cur) });
  }
  if (changed.length) await db.habitTarget.createMany({ data: changed.map((c) => row(c.level, c.to)) });
  return changed;
}

function cleanGoals(goals: unknown, mode: string): Res<{ goals: R.Goal[] }> {
  const gs = (Array.isArray(goals) ? goals : []).slice(0, 3).map((g) => ({ kind: g?.kind === "count" ? "count" : g?.kind === "pct" ? "pct" : "", value: Math.trunc(Number(g?.value)) }));
  if (gs.length !== 3) return fail("수준 1~3 목표를 모두 정해 주세요.", "goals");
  for (let i = 0; i < 3; i++) {
    const e = R.validateGoal(gs[i], mode);
    if (e) return fail(`수준 ${i + 1}: ${e}`, "goals");
  }
  return { ok: true, goals: gs as R.Goal[] };
}

// 막힘 카드가 떠 있을 때 고른 것으로 볼지 판단하고, 고른 것이면 셈 기준 주를 바꾼다.
async function resolveBlocked(h: FullPlan, now: number, kind: "AC_FIX" | "TARGET_LOWER" | "LEVEL_DOWN", line: string) {
  const today = todayOf(h, now);
  await addEvent(h, today, kind, `${today}일째 · ${line} (2주 연속 미달)`, R.weekOf(today));
  await db.habit.update({ where: { id: h.id }, data: { blockFrom: R.weekOf(today) + 1 } });
}

export async function savePlan(who: Who, x: PlanStepInput, now = Date.now()): Promise<Res> {
  const h = await target(who, x.habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("계획이 없어요.");
  if (!h.patternAt) return fail("패턴을 확정하면 열립니다.");
  if (h.state === "MAINTAIN" && x.startLevel != null && x.startLevel !== 3) return fail("유지 단계에서는 수준이 3으로 고정돼요.");
  const cues = list(x.cues), level1Sits = list(x.level1Sits), level2Sits = list(x.level2Sits), act = txt(x.breakAction);
  if (!cues.length) return fail("새 행동이 떠오르게 할 단서를 하나 이상 적어 주세요.", "cues");
  if (!x.incompatible) return fail("새 행동을 하는 동안 예전 행동을 함께 할 수 없는지 확인해 주세요.", "incompatible");
  if (!act) return fail("끊을 고리에서 할 행동을 적어 주세요.", "breakAction");
  if (!level1Sits.length) return fail("연습 수준 1 상황을 하나 이상 골라 주세요.", "level1Sits");
  const menu = cleanMenu(x.rewardMenu);
  if (!menu.length) return fail("보상을 하나 이상 정해 주세요.", "rewardMenu");
  if (menu.some((r) => !Number.isInteger(r.points) || r.points < 1 || r.points > 200)) return fail("보상 점수는 1~200점이에요.", "rewardMenu");
  if (menu.some((r) => r.badKind)) return fail("보상 종류는 선물 또는 즐기는 일 중에서 골라 주세요.", "rewardMenu");
  const selfPraise = R.cleanPraise(x.selfPraise);
  if (selfPraise == null) return fail(`나에게 할 칭찬은 ${R.PRAISE_MAX}자 이내로 적어 주세요.`, "selfPraise");
  const gg = cleanGoals(x.goals, h.mode);
  if (!gg.ok) return gg;
  const startLevel = x.startLevel === 3 && (h.baseline ?? 0) >= 70 ? 3 : 1;

  const today = todayOf(h, now);
  const blocked = R.blockedCard(toInput(h), today);
  const data = {
    cues, selfTalk: txt(x.selfTalk), incompatible: true, breakAction: act, rehearsal: txt(x.rehearsal), level1Sits, level2Sits,
    rewardMenu: menu.map((r): R.RewardItem => (r.kind ? { points: r.points, label: r.label, kind: r.kind } : { points: r.points, label: r.label })), selfPraise, favorite: txt(x.favorite), teamResult: txt(x.teamResult),
  };
  // A(계기) 묶음과 C(결과) 묶음이 바뀌었는지
  const acChanged = JSON.stringify([h.cues, h.selfTalk]) !== JSON.stringify([data.cues, data.selfTalk])
    || JSON.stringify([menuOf(h), h.favorite, h.teamResult]) !== JSON.stringify([data.rewardMenu, data.favorite, data.teamResult]);
  const otherChanged = JSON.stringify([h.breakAction, h.rehearsal, h.level1Sits, h.level2Sits]) !== JSON.stringify([data.breakAction, data.rehearsal, data.level1Sits, data.level2Sits]);
  await db.habit.update({ where: { id: h.id }, data: { ...data, ...(h.runDay == null ? { startLevel, planAt: new Date(now) } : {}) } });
  const changed = await writeGoals(h, gg.goals, now);
  if (h.runDay != null) {
    const lines: string[] = [];
    if (acChanged) lines.push(`계기·결과: 단서 ${data.cues.join(", ")}${data.selfTalk ? ` / 나에게 할 말 "${data.selfTalk}"` : ""} / 보상 ${data.rewardMenu.map((r) => `${r.label} ${r.points}점`).join(", ")}`);
    if (otherChanged) lines.push(`행동 계획: 끊을 때 할 행동 ${data.breakAction} / 수준 1 상황 ${data.level1Sits.join(", ")}${data.level2Sits.length ? ` / 수준 2 상황 ${data.level2Sits.join(", ")}` : ""}`);
    lines.push(...changed.map((c) => `수준 ${c.level} 목표 ${c.from ? R.goalShort(c.from) : "-"} → ${R.goalShort(c.to)}`));
    await addChangeLines(h, now, lines);
    for (const c of changed) await addEvent(h, today, c.lower ? "TARGET_LOWER" : "TARGET_EDIT", `${today}일째 · 수준 ${c.level} 목표 ${c.from ? R.goalShort(c.from) : "-"} → ${R.goalShort(c.to)}`);
    if (acChanged) await addEvent(h, today, "AC_FIX", `${today}일째 · 계기·결과 고침`);
    else if (otherChanged) await addEvent(h, today, "PLAN_EDIT", `${today}일째 · 행동 계획 고침`);
    if (blocked) {
      if (acChanged) await resolveBlocked(h, now, "AC_FIX", "계기·결과 고침");
      else if (blocked.level === 1 && changed.some((c) => c.level === 1 && c.lower)) await resolveBlocked(h, now, "TARGET_LOWER", "목표 낮춤");
    }
  }
  return { ok: true };
}

// 6단계 "목표 고치기": 수준별 목표만 고친다. 고친 날이 속한 주의 판정부터 쓴다.
export async function editGoals(who: Who, habitId: string | undefined, goals: { kind: string; value: number }[], now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || !h.active || isLegacy(h) || !h.planAt) return fail("계획이 없어요.");
  const gg = cleanGoals(goals, h.mode);
  if (!gg.ok) return gg;
  const today = todayOf(h, now);
  const blocked = R.blockedCard(toInput(h), today);
  const changed = await writeGoals(h, gg.goals, now);
  if (h.runDay != null && changed.length) {
    await addChangeLines(h, now, changed.map((c) => `수준 ${c.level} 목표 ${c.from ? R.goalShort(c.from) : "-"} → ${R.goalText(c.to)}`));
    for (const c of changed) await addEvent(h, today, c.lower ? "TARGET_LOWER" : "TARGET_EDIT", `${today}일째 · 수준 ${c.level} 목표 ${c.from ? R.goalShort(c.from) : "-"} → ${R.goalShort(c.to)}`);
    if (blocked && blocked.level === 1 && changed.some((c) => c.level === 1 && c.lower)) await resolveBlocked(h, now, "TARGET_LOWER", "목표 낮춤");
  }
  return { ok: true };
}

/* ───────── 5단계: 이대로 시작하기 ───────── */

export async function startRun(who: Who, habitId: string | undefined, agree: boolean, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("계획이 없어요.");
  if (h.runDay != null) return fail("이미 시작했어요.");
  if (!h.planAt) return fail("계획을 마치면 열립니다.");
  if (!agree) return fail("\"위 내용대로 하겠습니다\"에 체크해 주세요.", "agree");
  const today = todayOf(h, now);
  const lv = h.startLevel === 3 ? 3 : 1;
  const inp = toInput(h);
  const goals = [1, 2, 3].map((l) => R.targetAt(inp.targets, l, today) ?? R.recommendTargets(h.baseline).goals[l - 1]) as R.Goal[];
  const sup = await db.supporter.findFirst({ where: { habitId: h.id, orgId: h.orgId, leaderId: h.leaderId } });
  const contract = R.contractText({
    leaderName: who.name, startedAt: h.startedAt, runDay: today, situation: h.situation, newB: h.newB, goals,
    rewardLabel: menuOf(h).map((r) => `${r.label}(${r.points}점)`).join(", "), selfTalk: h.selfTalk,
    supporter: sup?.name ? { name: sup.name, role: sup.role, mailOn: sup.mailOn } : null,
  });
  const r = await db.habit.updateMany({
    where: { id: h.id, orgId: h.orgId, leaderId: h.leaderId, runDay: null },
    data: { runDay: today, state: "RUN", levels: [{ day: today, level: lv }], contract, contractAt: new Date(now) },
  });
  if (!r.count) return fail("이미 시작했어요.");
  // 시작한 날의 기록은 실행 기록이다
  await db.habitLog.updateMany({ where: { habitId: h.id, day: { gte: today } }, data: { kind: "RUN", level: lv } });
  return { ok: true };
}

/* ───────── 6단계 카드: 올리기·막힘·유지 시작 ───────── */

async function setLevel(h: FullPlan, today: number, level: number) {
  const levels = [...levelsOf(h), { day: today, level }];
  await db.habit.update({ where: { id: h.id }, data: { levels } });
  // 그날 중에 수준이 바뀌면 바뀐 수준으로 남긴다
  await db.habitLog.updateMany({ where: { habitId: h.id, day: today, kind: "RUN" }, data: { level } });
}

export async function chooseLevelUp(who: Who, habitId: string | undefined, up: boolean, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h) return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const card = R.levelUpCard(toInput(h), today);
  if (!card) return fail("지금은 고를 카드가 없어요.");
  if (up) {
    await setLevel(h, today, card.level + 1);
    await addEvent(h, today, "LEVEL_UP", `${today}일째 · 수준 ${card.level} → ${card.level + 1}`, card.week);
  } else await addEvent(h, today, "LEVEL_STAY", `${today}일째 · 수준 ${card.level} 한 주 더`, card.week);
  return { ok: true };
}

// 막힘 카드 "한 수준 낮추기"(수준 2·3). 수준 1의 "목표 낮추기"와 "계기·결과 고치기"는 4단계 저장(savePlan, editGoals)으로 고른다.
export async function lowerLevel(who: Who, habitId?: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h) return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const card = R.blockedCard(toInput(h), today);
  if (!card || card.level <= 1) return fail("지금은 고를 카드가 없어요.");
  await setLevel(h, today, card.level - 1);
  await resolveBlocked(h, now, "LEVEL_DOWN", `수준 ${card.level} → ${card.level - 1}`);
  return { ok: true };
}

export async function startMaintenance(who: Who, habitId?: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || h.state !== "RUN") return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const offer = R.maintenanceOffer(toInput(h), today);
  if (!offer) return fail("연습 수준 3에서 2주 연속 목표를 채우면 열립니다.");
  if (R.currentLevel(levelsOf(h)) !== 3) await setLevel(h, today, 3);
  await db.habit.update({ where: { id: h.id }, data: { state: "MAINTAIN", maintDay: today, stage8Day: h.stage8Day ?? offer.openDay } });
  await addEvent(h, today, "MAINT_START", `${today}일째 · 유지 단계 시작`);
  return { ok: true };
}

export async function continueRun(who: Who, habitId?: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || h.state !== "RUN") return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const offer = R.maintenanceOffer(toInput(h), today);
  if (!offer?.card) return fail("지금은 고를 카드가 없어요.");
  await addEvent(h, today, "RUN_CONTINUE", `${today}일째 · 실행 계속`);
  return { ok: true };
}

// 유지 끝 판정이 기준 미달일 때 "실행으로 돌아가기": 수준 3, 보상·알림 원래대로, 8단계 열림 셈을 처음부터(열린 날은 남김)
export async function returnToRun(who: Who, habitId?: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || h.state !== "MAINTAIN") return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const r = R.maintenanceResult(toInput(h), today);
  if (!r?.ended || r.reached) return fail("유지 4주가 끝난 뒤 고를 수 있어요.");
  const w = R.weekOf(today);
  await db.habit.update({ where: { id: h.id }, data: { state: "RUN", maintDay: null, stage8From: w, blockFrom: w } });
  await addEvent(h, today, "RUN_RETURN", `${today}일째 · 실행으로 돌아감 (유지 충족 ${r.met} / 판정 ${r.judged}주)`);
  return { ok: true };
}

/* ───────── 마치기, 다른 행동으로 바꾸기 ───────── */

async function closePlan(h: FullPlan, now: number, state: "DONE" | "CHANGED", endKind: "GOAL" | "STOP" | "CHANGE") {
  const today = todayOf(h, now);
  const r = await db.habit.updateMany({ where: { id: h.id, orgId: h.orgId, leaderId: h.leaderId, active: true }, data: { state, active: false, endedDay: today, endedAt: new Date(now), endKind } });
  if (!r.count) return false;
  if (endKind === "GOAL") await db.habitCheck.createMany({ data: R.checkDueDays(today).map((dueDay, i) => ({ orgId: h.orgId, leaderId: h.leaderId, habitId: h.id, round: i + 1, dueDay })), skipDuplicates: true });
  // 알림·지지자 메일 멈춤
  await db.reminderItem.updateMany({ where: { habitId: h.id, orgId: h.orgId, status: "HELD", at: { gte: new Date(now) } }, data: { status: "CANCELED" } });
  await endSupporter(h.orgId, h.leaderId, h.id, "PLAN_END", now);
  return true;
}

export async function finishPlan(who: Who, habitId: string | undefined, kind: "GOAL" | "STOP", now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || !h.active || isLegacy(h)) return fail("계획이 없어요.");
  if (h.runDay == null) return fail("시작 전에는 \"다른 행동으로 바꾸기\"만 할 수 있어요.");
  if (kind === "GOAL") {
    const r = h.state === "MAINTAIN" ? R.maintenanceResult(toInput(h), todayOf(h, now)) : null;
    if (!r?.reached) return fail("유지 단계 기준을 채우면 고를 수 있어요.");
  }
  return (await closePlan(h, now, "DONE", kind)) ? { ok: true } : fail("이미 마친 계획이에요.");
}

// "다른 행동으로 바꾸기": 기록은 지우지 않는다. 이전 방식 계획도 같은 동작.
export async function changePlan(who: Who, habitId: string | undefined, now = Date.now()): Promise<Res<{ prefill: { oldB: string; newB: string; metric: string } | null }>> {
  const h = await target(who, habitId, now);
  if (!h || !h.active) return fail("계획이 없어요.");
  await closePlan(h, now, "CHANGED", "CHANGE");
  return { ok: true, prefill: isLegacy(h) ? { oldB: h.oldB, newB: h.newB, metric: h.metric } : null };
}

/* ───────── 보상 받기 ───────── */

export async function claimReward(who: Who, habitId: string | undefined, index: number, now = Date.now()): Promise<Res<{ points: number }>> {
  // 유지 4주차 다음 주는 마친 계획에서도 받을 수 있어 habitId가 있으면 마친 계획도 찾는다
  const h = await target(who, habitId, now);
  if (!h) return fail("계획이 없어요.");
  const today = todayOf(h, now);
  const inp = toInput(h);
  const win = R.rewardWindow(inp, today);
  if (!win.open) return fail("이번 주 목표를 채우면 다음 주에 보상을 받을 수 있어요.");
  const item = menuOf(h)[index];
  if (!item || !win.choices.some((c) => c.label === item.label && c.points === item.points)) return fail("점수가 모자라요.");
  try {
    await db.habitReward.create({ data: { orgId: h.orgId, leaderId: h.leaderId, habitId: h.id, day: today, week: win.week, label: item.label, points: item.points } });
  } catch {
    return fail("이번 주에는 이미 보상을 받았어요.");
  }
  return { ok: true, points: R.points(toInput(await reload(h))).available };
}

/* ───────── 7·8단계 ───────── */

export async function saveRelapse(who: Who, habitId: string | undefined, pairs: { situation: string; action: string }[], afterMiss: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || !h.active || h.runDay == null) return fail("계약서에서 \"이대로 시작하기\"를 누르면 열립니다.");
  const ps = (Array.isArray(pairs) ? pairs : []).map((p) => ({ situation: txt(p?.situation), action: txt(p?.action) })).filter((p) => p.situation && p.action).slice(0, 10);
  if (!ps.length) return fail("무너지기 쉬운 상황과 그때 할 행동을 한 쌍 이상 적어 주세요.");
  await db.habit.update({ where: { id: h.id }, data: { relapse: ps, afterMiss: txt(afterMiss) } });
  return { ok: true };
}

export async function saveMaintPlan(who: Who, habitId: string | undefined, dropCues: string[], naturalResult: string, now = Date.now()): Promise<Res> {
  const h = await target(who, habitId, now);
  if (!h || h.state !== "MAINTAIN") return fail("유지 단계에서 쓸 수 있어요.");
  await db.habit.update({ where: { id: h.id }, data: { dropCues: list(dropCues).filter((c) => h.cues.includes(c)), naturalResult: txt(naturalResult) } });
  return { ok: true };
}

/* ───────── 마친 뒤 확인, 같은 계획 다시 시작 ───────── */

// 홈 확인 카드: 목표 도달로 마친 계획 중 지금 확인할 회차
export async function homeCheck(who: Who, now = Date.now()) {
  const done = await db.habit.findMany({ where: { orgId: who.orgId, leaderId: who.id, endKind: "GOAL" }, include: { checks: true }, orderBy: { endedAt: "desc" } });
  for (const h of done) {
    const answered = Object.fromEntries(h.checks.filter((c) => c.answer).map((c) => [c.round, true]));
    const c = R.activeCheck(h.endedDay!, h.endKind, todayOf(h, now), answered);
    if (c) {
      const row = h.checks.find((x) => x.round === c.round);
      if (row) return { checkId: row.id, habitId: h.id, newB: h.newB, round: c.round };
    }
  }
  return null;
}

export async function answerCheck(who: Who, checkId: string, answer: "KEEP" | "SHAKY", now = Date.now()): Promise<Res<{ canRestart: boolean }>> {
  const c = await db.habitCheck.findFirst({ where: { id: checkId, orgId: who.orgId, leaderId: who.id }, include: { habit: { include: { checks: true } } } });
  if (!c || !["KEEP", "SHAKY"].includes(answer)) return fail("확인할 카드가 없어요.");
  const answered = Object.fromEntries(c.habit.checks.filter((x) => x.answer).map((x) => [x.round, true]));
  const cur = R.activeCheck(c.habit.endedDay!, c.habit.endKind, todayOf(c.habit, now), answered);
  if (!cur || cur.round !== c.round) return fail("확인할 카드가 없어요.");
  await db.habitCheck.update({ where: { id: c.id }, data: { answer, answeredAt: new Date(now) } });
  const busy = await db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true }, select: { id: true } });
  return { ok: true, canRestart: answer === "SHAKY" && !busy };
}

// 다시 시작할 때 옮겨 오는 값(수준별 목표, 지지자, 계약서 문장). 다시 시작 화면의 미리보기와 같은 계산을 쓴다.
export async function restartParts(who: Who, o: Awaited<ReturnType<typeof db.habit.findFirstOrThrow<{ include: typeof FULL }>>>, startedAt: Date) {
  const oi = toInput(o);
  const goals = [1, 2, 3].map((l) => R.targetAt(oi.targets, l, o.endedDay ?? 1e9) ?? R.recommendTargets(o.baseline).goals[l - 1]) as R.Goal[];
  const sup = await db.supporter.findFirst({ where: { habitId: o.id, orgId: who.orgId, leaderId: who.id } });
  const contract = R.contractText({
    leaderName: who.name, startedAt, runDay: 1, situation: o.situation, newB: o.newB, goals,
    rewardLabel: menuOf(o).map((r) => `${r.label}(${r.points}점)`).join(", "), selfTalk: o.selfTalk,
    supporter: sup?.name ? { name: sup.name, role: sup.role, mailOn: false } : null,
  });
  return { goals, sup, contract };
}

export async function restartPreview(who: Who, checkId: string) {
  const c = await db.habitCheck.findFirst({ where: { id: checkId, orgId: who.orgId, leaderId: who.id, answer: "SHAKY", restartId: null }, include: { habit: { include: FULL } } });
  if (!c) return null;
  return (await restartParts(who, c.habit, new Date())).contract;
}

// "같은 계획 다시 시작": 1·3·4단계, 수준별 목표, 계약서를 복사한 새 계획을 6단계부터(관찰 없음). 지지자 메일은 꺼진 채(이름·역할만) 복사.
export async function restartSame(who: Who, checkId: string, level: number, agree: boolean, now = Date.now()): Promise<Res<{ id: string }>> {
  const c = await db.habitCheck.findFirst({ where: { id: checkId, orgId: who.orgId, leaderId: who.id, answer: "SHAKY", restartId: null }, include: { habit: { include: FULL } } });
  if (!c) return fail("다시 시작할 계획이 없어요.");
  if (![1, 2, 3].includes(level)) return fail("시작 수준을 골라 주세요.", "level");
  if (!agree) return fail("\"위 내용대로 하겠습니다\"에 체크해 주세요.", "agree");
  if (await db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true }, select: { id: true } })) return fail("지금 계획을 마친 뒤 다시 시작할 수 있어요.");
  const o = c.habit;
  const startedAt = new Date(now);
  const { goals, sup, contract } = await restartParts(who, o, startedAt);
  const n = await db.habit.create({
    data: {
      orgId: who.orgId, leaderId: who.id, startedAt, state: "RUN", active: true, mode: o.mode,
      oldB: o.oldB, newB: o.newB, metric: o.metric, situation: o.situation, cueTimes: o.cueTimes ?? [], gains: o.gains, losses: o.losses, reminder: o.reminder, origin: o.origin, basis: o.basis,
      obsEndDay: 0, baseline: o.baseline, // 관찰 없음(0). 기준선은 이전 계획 값을 참고로 보여 준다.
      patternA: o.patternA, patternB: o.patternB, patternC: o.patternC, chain: o.chain, breakAt: o.breakAt, breakAction: o.breakAction, patternAt: startedAt,
      cues: o.cues, selfTalk: o.selfTalk, selfPraise: o.selfPraise, incompatible: o.incompatible, rehearsal: o.rehearsal, level1Sits: o.level1Sits, level2Sits: o.level2Sits,
      rewardMenu: o.rewardMenu ?? [], favorite: o.favorite, teamResult: o.teamResult, startLevel: level === 3 ? 3 : 1, planAt: startedAt,
      runDay: 1, levels: [{ day: 1, level }], contract, contractAt: startedAt, restartOf: o.id,
    },
  });
  const rec = R.recommendTargets(o.baseline).goals;
  await db.habitTarget.createMany({ data: goals.map((g, i) => ({ orgId: who.orgId, leaderId: who.id, habitId: n.id, level: i + 1, kind: g.kind, value: g.value, fromDay: 1, recommended: false, recKind: rec[i].kind, recValue: rec[i].value })) });
  if (sup?.name) await db.supporter.create({ data: { orgId: who.orgId, leaderId: who.id, habitId: n.id, name: sup.name, role: sup.role } });
  await db.habitCheck.update({ where: { id: c.id }, data: { restartId: n.id } });
  return { ok: true, id: n.id };
}

/* ───────── 알림 ───────── */

export async function saveReminders(who: Who, s: { cueOn: boolean; dayEndOn: boolean; dayEndTime: string }): Promise<Res> {
  const t = String(s.dayEndTime ?? "18:00").trim();
  if (!R.validTime(t)) return fail("시각을 HH:MM으로 적어 주세요.", "dayEndTime");
  await db.reminderSetting.upsert({ where: { leaderId: who.id }, create: { orgId: who.orgId, leaderId: who.id, cueOn: !!s.cueOn, dayEndOn: !!s.dayEndOn, dayEndTime: t }, update: { cueOn: !!s.cueOn, dayEndOn: !!s.dayEndOn, dayEndTime: t } });
  return { ok: true };
}

// 보낼 알림 목록 쌓기(하루 1번 작업, 모든 회사). 보내는 수단은 다음 할 일 6번에서 정하므로 status HELD로만 남는다.
// dayMs: 그날 한국 0시(UTC ms). 같은 알림은 한 번만(리더·종류·시각 유일).
export async function queueReminders(dayMs: number, now = Date.now(), orgId?: string) {
  const plans = await db.habit.findMany({
    where: { active: true, org: { contractEndedAt: null }, state: { in: ["OBSERVE", "PLAN", "RUN", "MAINTAIN"] }, ...(orgId ? { orgId } : {}) },
    select: { id: true, orgId: true, leaderId: true, state: true, situation: true, newB: true, selfTalk: true, cueTimes: true, startedAt: true, leader: { select: { reminderSet: true } }, logs: { select: { day: true } } },
  });
  let made = 0;
  for (const p of plans) {
    const set = p.leader.reminderSet ?? { cueOn: true, dayEndOn: true, dayEndTime: "18:00" };
    const day = R.planDay(p.startedAt, dayMs);
    const items = R.remindersFor({ state: p.state, situation: p.situation, newB: p.newB, selfTalk: p.selfTalk, cueTimes: cuesOf(p) }, set, dayMs, p.logs.some((l) => l.day === day));
    const fresh = items.filter((i) => i.at >= now);
    if (!fresh.length) continue;
    const r = await db.reminderItem.createMany({ data: fresh.map((i) => ({ orgId: p.orgId, leaderId: p.leaderId, habitId: p.id, kind: i.kind, at: new Date(i.at), text: i.text })), skipDuplicates: true });
    made += r.count;
  }
  return { made };
}

/* ───────── 화면용 묶음(새 화면이 쓴다) ───────── */

export async function planView(who: Who, now = Date.now()) {
  const h = await activePlan(who, now);
  if (!h) return null;
  const today = todayOf(h, now);
  const inp = toInput(h);
  const legacy = isLegacy(h);
  const abc = await db.habitAbc.count({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id } });
  const sc = R.scenes(inp.logs);
  const maint = h.maintDay != null ? { weekNo: R.maintWeekNo(h.maintDay, today), result: R.maintenanceResult(inp, today) } : null;
  return {
    plan: {
      id: h.id, state: h.state, mode: h.mode, oldB: h.oldB, newB: h.newB, metric: h.metric, situation: h.situation,
      runDay: h.runDay, obsEndDay: h.obsEndDay, baseline: h.baseline, contract: h.contract, contractChanges: changesOf(h),
      level: R.currentLevel(levelsOf(h)), cueTimes: cuesOf(h), rewardMenu: menuOf(h), selfPraise: h.selfPraise,
    },
    today, week: R.weekOf(today), legacy,
    steps: R.steps({ state: h.state, obsEndDay: h.obsEndDay, patternAt: h.patternAt, planAt: h.planAt, runDay: h.runDay, relapseCount: ((h.relapse as unknown[]) ?? []).length, stage8Day: h.stage8Day, maintDay: h.maintDay }),
    observation: h.state === "OBSERVE" || h.obsEndDay != null ? {
      scenes: h.obsEndDay != null ? R.baselineOf(inp.logs, h.obsEndDay).scenes : sc,
      latestOpen: R.kstDate(R.dayStartMs(h.startedAt, R.OBS_MAX_DAYS + 1)),
      end: h.obsEndDay, ...(h.obsEndDay ? R.baselineOf(inp.logs, h.obsEndDay) : {}),
      few: h.obsEndDay === R.OBS_MAX_DAYS && R.baselineOf(inp.logs, R.OBS_MAX_DAYS).scenes < R.OBS_MIN_SCENES,
    } : null,
    recommend: R.recommendTargets(h.baseline),
    cards: legacy ? null : {
      levelUp: R.levelUpCard(inp, today),
      blocked: R.blockedCard(inp, today),
      maintenance: R.maintenanceOffer(inp, today),
    },
    maint,
    points: R.points(inp),
    reward: R.rewardWindow(inp, today),
    progress: R.thisWeekProgress(inp, today),
    weeks: R.endedRunWeeks(inp, today),
    abcCount: abc,
    events: h.events.map((e) => ({ day: e.day, kind: e.kind, label: R.EVENT_LABEL[e.kind] ?? e.kind, line: e.line })),
  };
}

// 지난 계획 목록(과제 이름, 기간, 마친 방식, 다음 확인일)
export async function pastPlans(who: Who, now = Date.now()) {
  const xs = await db.habit.findMany({ where: { orgId: who.orgId, leaderId: who.id, active: false }, include: { checks: true }, orderBy: { endedAt: "desc" } });
  return xs.map((h) => {
    const t = todayOf(h, now);
    const next = h.checks.filter((c) => c.dueDay >= t && !c.answer).sort((a, b) => a.dueDay - b.dueDay)[0];
    return { id: h.id, newB: h.newB, startedAt: h.startedAt, endedAt: h.endedAt, endKind: h.endKind, nextCheck: next ? R.kstDate(R.dayStartMs(h.startedAt, next.dueDay)) : null };
  });
}
