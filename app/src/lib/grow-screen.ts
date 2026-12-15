// 성장 계획 화면이 읽는 값을 한 번에 모은다(서버 전용). 모든 조회는 growth.ts(회사·리더 본인으로 거름)를 거친다.
import * as G from "./growth";
import * as R from "./growth-rules";
import { db } from "./db";

export async function loadGrow(who: G.Who, now = Date.now()) {
  const h = await G.activePlan(who, now);
  if (!h) return null;
  const v = (await G.planView(who, now))!;
  const inp = G.toInput(h);
  const today = v.today;
  const lg = (d: number) => h.logs.find((l) => l.day === d);
  const cnt = (d: number) => { const l = lg(d); return { done: l?.done ?? 0, miss: l?.miss ?? 0, none: l?.none ?? false }; };
  const rec = R.recommendTargets(h.baseline).goals;
  const goals = [1, 2, 3].map((lv) => { const t = R.targetAt(inp.targets, lv, today); return t ? { kind: t.kind, value: t.value, rec: t.kind === rec[lv - 1].kind && t.value === rec[lv - 1].value } : { ...rec[lv - 1], rec: true }; });
  const level = v.plan.level;
  const goalNow = level ? R.targetAt(inp.targets, level, today) : null;
  return { h, v, inp, today, lg, cnt, cntToday: cnt(today), cntYday: cnt(today - 1), goals, rec, goalNow, ydayAt: R.dayStartMs(h.startedAt, today - 1) };
}
export type GrowData = NonNullable<Awaited<ReturnType<typeof loadGrow>>>;

// 마친 뒤 확인 카드가 있으면(홈) 카드 정보. 진행 중 계획이 있으면 다시 시작은 막힌다.
export async function loadCheck(who: G.Who, now = Date.now()) {
  const c = await G.homeCheck(who, now);
  if (!c) return null;
  const busy = await db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true }, select: { id: true } });
  const h = await db.habit.findFirst({ where: { id: c.habitId, orgId: who.orgId, leaderId: who.id }, select: { endedAt: true, startedAt: true } });
  return { ...c, busy: !!busy, endedAt: h?.endedAt ?? null };
}
