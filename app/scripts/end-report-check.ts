// 성장 계획 종료 리포트 서버 점검(DB 사용, AI 없음). 기획서 docs/specs/2026-12-09-end-report.md 9장 수락 기준 중 서버에서 확인할 수 있는 것.
// 실행: cd app && npm run check:end-report
// 날짜는 시계를 바꾸지 않고 함수에 now를 넘겨 옮긴다(계획 시작 = 2026-01-05(월) 12:00 KST = 1일째).
// 가상 회사는 scripts/growth-timetravel.mjs의 createFixture로 만들고 끝에 cleanOrg로 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import * as R from "../src/lib/growth-rules";
import * as E from "../src/lib/end-report";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const DAY = R.DAY;
const T0 = Date.UTC(2026, 0, 5, 3, 0); // 2026-01-05(월) 12:00 KST
const at = (d: number, h = 12) => T0 + (d - 1) * DAY + (h - 12) * 36e5;
const LEADER_BANNED = ["실패", "90일", "습관이 굳었", "자리 잡", "효과가 있다", "유의"];
const HR_BANNED = ["목표 도달", "여기서 마침", "관찰", "기준선", "연습 수준", "유지 단계", "지지자", "이어지고 있어요", "흔들렸어요", "다시 시작"];

/* ───── 순수 계산용 계획 만들기 ───── */
type L = [day: number, done: number, miss: number, kind?: string, level?: number];
const logs = (xs: L[]): R.DayLog[] => xs.map(([day, done, miss, kind = "RUN", level = 1]) => ({ day, done, miss, none: false, kind, level: kind === "RUN" ? level : null }));
const tg = (goals: [string, number][], fromDay = 1): R.Target[] => goals.map(([kind, value], i) => ({ level: i + 1, kind, value, fromDay, seq: i }));
const PCT = tg([["pct", 30], ["pct", 50], ["pct", 70]]);
function plan(o: Partial<R.PlanInput>): R.PlanInput {
  return {
    state: "DONE", mode: "count", runDay: 8, obsEndDay: 7, levels: [{ day: 8, level: 1 }], targets: PCT, logs: [], blockFrom: null, stage8From: null, stage8Day: null,
    maintDay: null, endedDay: 29, endKind: "STOP", events: [], rewardsTaken: [], rewardMenu: [], ...o,
  };
}
function data(p: R.PlanInput, o: Partial<E.LeaderPlanData> = {}): E.LeaderPlanData {
  return { id: "x", newB: "답을 주기 전에 질문 먼저 하기", startedAt: T0, endedAt: at(p.endedDay!), endKind: (p.endKind ?? "STOP") as "GOAL" | "STOP", restartOf: null, baseline: 20, startLevel: 1, plan: p, eventLines: [], ...o };
}
const rv = (id: string, sentAt: number, o: Partial<E.RoundView> = {}): E.RoundView => ({ id, no: 1, sentAt, asked: 5, done: 4, closed: true, open: true, byQ: [3, 3, 3], avg: 3, ...o });

// E2 예: 관찰 장면 6건, 수준 1에서 끝난 주 3개(3·2 판정일 4 / 1·1 판정일 2 / 4·1 판정일 5)
const OBS6 = logs([[1, 1, 0, "OBS"], [2, 0, 1, "OBS"], [3, 0, 1, "OBS"], [4, 0, 1, "OBS"], [5, 0, 1, "OBS"], [6, 0, 1, "OBS"]]);
const E2LOGS = [...OBS6, ...logs([[8, 2, 0], [9, 1, 0], [10, 0, 1], [11, 0, 1], [15, 1, 0], [16, 0, 1], [22, 1, 0], [23, 1, 0], [24, 1, 0], [25, 1, 0], [26, 0, 1]])];

async function main() {
  /* ═════ 1. 리더 리포트 순수 계산 ═════ */
  {
    const p = plan({ logs: E2LOGS });
    const r = E.buildLeaderReport(data(p), [], 3, [], at(40));
    const l1 = r.levels[0];
    ok(l1.weeks === 3 && l1.pending === 1 && l1.rate === 70 && l1.met === 2, "E2: 수준 1 요약 = 끝난 주 3, 보류 1, 성공률 70%(판정일 3일 이상 주만 합산)");
    ok(r.weeks.map((w) => w.rate).join() === "60,,80" && r.weeks[1].judgment === "PENDING", "E2: 주별 표 두 번째 주 성공률 '-'(판정일 2일, 보류)");
    ok(r.baseline.status === "VALUE" && r.baseline.value === 20 && r.baseline.scenes === 6, "E2: 기준선 20% · 장면 6건");
    ok(!r.levels[1].applicable && !r.levels[2].applicable, "A4: 끝난 주가 없는 수준은 해당 없음");
    ok(r.finalWeek?.week === 5 && r.weeks.length === 3 && r.weeks.every((w) => w.week < 5), "끝난 주: 마친 날이 속한 주는 '마친 주'로 따로(판정 없음)");
    ok(r.last4.count === 3 && r.last4.rate === 70 && r.conclusion === "기준선 20%에서 시작해 마지막 3주는 70%였어요. 같은 방식으로 센 숫자이고, 계획 때문이라고 단정할 수는 없어요.", "A5·A6: 최근 주 합산 70%, 한 줄 결론(평가어 없음)");
    ok(r.head.totalDays === 29 && r.head.obsDays === 7 && r.head.runDays === 22 && r.head.runWeeks === 4 && r.head.startDate === "2026-01-05" && r.head.endDate === "2026-02-02", "E1: 머리 기간(총 29일, 관찰 7일, 실행 22일 = 4주, KST 날짜)");
  }
  {
    const pn = E.buildLeaderReport(data(plan({ logs: logs([[1, 0, 0, "OBS"]]) }), { baseline: null }), [], 3, [], at(40));
    const pz = E.buildLeaderReport(data(plan({ logs: OBS6.map((l) => ({ ...l, done: 0, miss: 1 })) }), { baseline: 0 }), [], 3, [], at(40));
    ok(pn.baseline.status === "NONE" && pn.baseline.value === null && pn.baseline.scenes === 0, "E3: 기준선 비어 있음 → NONE(관찰 장면 0건), 0%로 보내지 않음");
    ok(pz.baseline.status === "VALUE" && pz.baseline.value === 0 && pz.baseline.scenes === 6, "E3: 기준선 0% → 0%(장면 6건)");
  }
  {
    const p = plan({ endedDay: 8, logs: [...OBS6, ...logs([[8, 1, 0]])] });
    const r = E.buildLeaderReport(data(p), [], 3, [], at(9));
    ok(r.weeks.length === 0 && r.conclusion === "끝난 주가 없어 수준별 성공률은 아직 없어요." && r.levels.every((l) => !l.applicable) && r.last4.rate === null, "E4: 시작 직후 마침 → 끝난 주 0, '끝난 주가 없어 수준별 성공률은 아직 없어요', 오류 없음");
    ok(r.pulse.reason === "NONE" && r.pulse.diff === null, "E4: 팀 펄스 비교할 회차 없음");
    ok(r.head.runWeeks === 1 && r.head.runDays === 1, "E4: 실행 1일 = 1주");
  }
  {
    const p = plan({ logs: logs([[8, 1, 0], [9, 0, 1], [15, 1, 0], [16, 1, 0], [22, 0, 1], [23, 1, 0]]) });
    const r = E.buildLeaderReport(data(p), [], 3, [], at(40));
    ok(r.levels[0].weeks === 3 && r.levels[0].rate === null && r.levels[0].fewRecords && r.weeks.every((w) => w.rate === null), "E5: 판정일 2일 주만 있는 수준 → 성공률 '-', 기록이 적어 계산하지 않음");
  }
  {
    const p = plan({ targets: tg([["count", 2], ["pct", 50], ["pct", 70]]), logs: logs([[8, 1, 0], [9, 1, 0]]), endedDay: 15 });
    const r = E.buildLeaderReport(data(p), [], 3, [], at(20));
    ok(r.weeks[0].judgment === "MET" && r.weeks[0].rate === null && r.weeks[0].goal?.kind === "count" && r.weeks[0].done === 2, "E6: 횟수 목표 2번, 했어요 2번·판정일 2일 → 충족, 성공률 '-'");
  }
  {
    const ev = [
      { kind: "LEVEL_UP", week: 2, day: 15, line: "15일째 · 수준 1 → 2" },
      { kind: "TARGET_LOWER", week: null, day: 29, line: "29일째 · 수준 2 목표 50% → 40%" },
      { kind: "LEVEL_DOWN", week: 4, day: 22, line: "22일째 · 수준 2 → 1 (2주 연속 미달)" },
      { kind: "TARGET_LOWER", week: 5, day: 29, line: "29일째 · 목표 낮춤 (2주 연속 미달)" }, // 막힘 카드 행(에피소드). 목표 낮춤 횟수에 다시 세지 않음
      { kind: "PLAN_EDIT", week: null, day: 20, line: "20일째 · 행동 계획 고침" },
    ];
    const p = plan({ levels: [{ day: 8, level: 1 }, { day: 15, level: 2 }, { day: 22, level: 1 }], endedDay: 36, events: ev });
    const c = E.buildLeaderReport(data(p, { eventLines: ev }), [], 3, [], at(40)).levelChanges;
    ok(c.up === 1 && c.down === 1 && c.targetLower === 1 && c.targetEdit === 0 && c.stay === 0, "E7: 올림 1, 낮춤 1, 목표 낮춤 1(카드 행은 두 번 세지 않음)");
    ok(c.timeline.map((x) => x.day).join() === "15,22,29" && c.timeline[0].line.startsWith("15일째 · 수준 1 → 2"), "E7: 시간표가 날짜순, '{N}일째 · 수준 …' 줄");
    ok(c.startLevel === 1 && c.endLevel === 1 && c.maxLevel === 2, "E7: 시작 수준 1, 마칠 때 수준 1, 최고 수준 2");
  }
  {
    // 수준 2에서 3·4주차 미달 → 29일째(5주차) 카드에서 한 수준 낮추기, 6주차 충족. 22일째 카드 없이 스스로 계기·결과 고침(week 없음).
    const ev = [
      { kind: "AC_FIX", week: null, day: 22, line: "22일째 · 계기·결과 고침" },
      { kind: "LEVEL_DOWN", week: 5, day: 29, line: "29일째 · 수준 2 → 1 (2주 연속 미달)" },
    ];
    const lg = logs([
      [15, 0, 1, "RUN", 2], [16, 0, 1, "RUN", 2], [17, 1, 0, "RUN", 2], [18, 0, 1, "RUN", 2], [19, 0, 1, "RUN", 2], [20, 0, 1, "RUN", 2], [21, 0, 1, "RUN", 2],
      [22, 0, 1, "RUN", 2], [23, 0, 1, "RUN", 2], [24, 0, 1, "RUN", 2], [25, 1, 0, "RUN", 2], [26, 0, 1, "RUN", 2], [27, 0, 1, "RUN", 2], [28, 0, 1, "RUN", 2],
      [36, 1, 0], [37, 1, 0], [38, 1, 0], [39, 1, 0],
    ]);
    const p = plan({ mode: "day", levels: [{ day: 8, level: 1 }, { day: 15, level: 2 }, { day: 29, level: 1 }], logs: lg, endedDay: 44, events: ev, blockFrom: 6 });
    const b = E.buildLeaderReport(data(p, { eventLines: ev }), [], 3, [], at(50)).blocks;
    ok(b.chosen.length === 1 && b.chosen[0].choice === "LEVEL_DOWN" && b.chosen[0].day === 29, "E8: 막힘 에피소드 1건(카드에서 고른 것만, 스스로 고친 AC_FIX 제외)");
    ok(b.chosen[0].nextWeek === 6 && b.chosen[0].nextJudgment === "MET" && b.unchosenAtEnd === 0 && b.total === 1, "E8: 고른 뒤 첫 판정 주(6주차) 충족, 총 1건");
    const p2 = plan({ ...p, endedDay: 29, events: [], blockFrom: null });
    const b2 = E.buildLeaderReport(data(p2), [], 3, [], at(50)).blocks;
    ok(b2.chosen.length === 0 && b2.unchosenAtEnd === 1 && b2.total === 1, "E8: 마칠 때 막힘 카드가 떠 있었음 → 고르지 않고 마침 1건, 총수에 포함");
    const p3 = plan({ ...p, endedDay: 31, events: ev.slice(1), blockFrom: 6 });
    ok(E.buildLeaderReport(data(p3, { eventLines: ev.slice(1) }), [], 3, [], at(50)).blocks.chosen[0].nextJudgment === null, "E8: 고른 뒤 끝난 주가 없으면 '아직 없음'");
  }
  {
    // 유지: 29일째 시작(5주차 = 유지 0주), 유지 1~4주 = 6~9주차: 충족·충족·미달·충족
    const wk = (w: number, d: number, m: number) => Array.from({ length: d + m }, (_, i) => [R.weekFirst(w) + i, i < d ? 1 : 0, i < d ? 0 : 1, "RUN", 3] as L);
    const lg = logs([...wk(6, 4, 1), ...wk(7, 5, 0), ...wk(8, 2, 2), ...wk(9, 3, 1)]);
    const base = { mode: "day", levels: [{ day: 8, level: 3 }], maintDay: 29, logs: lg, endKind: "GOAL" };
    const r = E.buildLeaderReport(data(plan({ ...base, endedDay: 64 })), [], 3, [], at(70));
    ok(r.maintenance?.completed && r.maintenance.met === 3 && r.maintenance.judged === 4 && r.maintenance.weeks.map((w) => w.judgment).join() === "MET,MET,MISSED,MET", "E9: 유지 표 충족·충족·미달·충족, 충족 3 / 판정 4");
    ok(r.weeks.filter((w) => w.phase === "MAINT").map((w) => w.maintNo).join() === "1,2,3,4" && r.head.maintWeeks === 4, "A9: 주별 표에서 유지 1~4주 구분, 유지 4주");
    const r2 = E.buildLeaderReport(data(plan({ ...base, endedDay: 45, endKind: "STOP" })), [], 3, [], at(70));
    ok(r2.maintenance && !r2.maintenance.completed && r2.maintenance.endedInWeek === 2 && r2.maintenance.reached === null && r2.maintenance.weeks.length === 1, "E9: 유지 2주째에 마침 → 끝난 유지 주만, 기준 충족 여부 없음");
    ok(E.buildLeaderReport(data(plan({ endedDay: 29 })), [], 3, [], at(70)).maintenance === null, "A9: 유지 시작 전에 마친 계획은 유지 구역 없음");
  }
  {
    // 팀 펄스 선택(4절). 시작 = T0, 마친 날 = 50일째
    const end = at(50);
    const pre = rv("a", T0 - 3 * DAY), post = rv("b", end + 2 * DAY, { no: 2, byQ: [3.5, 3.8, 3.4], avg: 3.6 });
    const v = E.leaderPulseView([pre, post], T0, end, 3);
    ok(v.reason === "OK" && v.diff?.avg === 0.6 && v.diff.byQ.join() === "0.5,0.8,0.4" && v.post.status === "OPEN" && "done" in v.post && v.post.done === 4 && v.post.asked === 5 && v.post.missing === 1, "E10 순수: 전·후 평균, 차이 +0.6, 응답 4명(초대 5명 중), 빠진 1명");
    ok(!JSON.stringify({ pre: v.pre, post: v.post, diff: v.diff }).match(/answers|value|min|max|range/i), "E10 순수: 개별 응답·최솟값·최댓값·범위 없음");
    const few = E.leaderPulseView([pre, rv("b", end + 2 * DAY, { done: 2, open: false, byQ: null, avg: null })], T0, end, 3);
    ok(few.reason === "MASKED" && few.post.status === "FEW" && !("avg" in few.post) && few.diff === null, "E11: 후 회차 응답 t 미만 → 후 칸 가림, 차이 가림");
    const wait = E.leaderPulseView([pre, rv("b", end + 2 * DAY, { closed: false, open: false, byQ: null, avg: null })], T0, end, 3);
    ok(wait.reason === "WAITING" && wait.post.status === "WAITING", "E11: 후 회차가 아직 안 열림 → '마친 뒤 회차가 열리면 채워져요'(WAITING)");
    const gap = E.leaderPulseView([rv("a", T0), rv("b", T0 + 20 * DAY)], T0, T0 + 10 * DAY, 3);
    ok(gap.reason === "GAP" && gap.diff === null, "E11: 전·후 간격 28일 미만 → 비교 가림");
    ok(E.leaderPulseView([pre], T0, end, 3).reason === "PRE_ONLY" && E.leaderPulseView([post], T0, end, 3).reason === "POST_ONLY", "4절: 시작 무렵 회차만 / 마친 무렵 회차만");
    const two = E.pickPrePost([rv("a", T0 - 10 * DAY), rv("a2", T0 + 5 * DAY), rv("b", end - 5 * DAY), rv("b2", end + 10 * DAY)], T0, end);
    ok(two.pre.round?.id === "a" && two.post.round?.id === "b2", "4절: 전은 창 안 가장 이른, 후는 창 안 가장 늦은 열린 회차");
  }
  {
    const rows = (a: (string | null)[]) => a.map((answer, i) => ({ round: i + 1, dueDay: 50 + [28, 56, 84][i], answer, restartId: answer === "SHAKY" ? "new" : null }));
    const s = (today: number, a: (string | null)[] = [null, null, null]) => E.checkSchedule("GOAL", 50, T0, today, rows(a));
    ok(s(60).rows.map((r) => r.status).join() === "SCHEDULED,SCHEDULED,SCHEDULED" && s(60).rows.map((r) => r.dueDay).join() === "78,106,134" && s(60).rows[0].date === "2026-03-23", "E12: 확인일 D+28·56·84 날짜, 상태 예정");
    ok(s(78).rows[0].status === "SHOWING" && s(106).rows[0].status === "NO_ANSWER" && s(106).rows[1].status === "SHOWING", "E12: D+28 → 카드 표시 중, 다음 확인일이 오면 답 없음");
    ok(s(80, ["SHAKY", null, null]).rows[0].status === "SHAKY" && s(80, ["SHAKY", null, null]).rows[0].restartId === "new" && s(120, ["KEEP", null, null]).rows[0].status === "KEEP", "E12: 흔들렸어요·이어지고 있어요 표시, 다시 시작 링크 id");
    ok(!E.checkSchedule("STOP", 50, T0, 80, []).auto, "E12: STOP으로 마침 → 자동 확인 없음");
  }
  {
    const r = E.buildLeaderReport(data(plan({ obsEndDay: 0, runDay: 1, levels: [{ day: 1, level: 2 }], logs: logs([[1, 1, 0, "RUN", 2]]), endedDay: 20 }), { restartOf: "old", baseline: 40 }), [], 3, [], at(30));
    ok(r.head.restart && r.head.obsDays === 0 && r.baseline.status === "PREV" && r.baseline.value === 40, "E14: 다시 시작한 계획 → 머리 표시, 관찰 0일, 기준선은 이전 값(참고)");
  }
  {
    const lines = [...E.LEADER_FOOTER, E.BASELINE_NOTE, ...E.PULSE_NOTES,
      E.conclusionLine({ status: "VALUE", value: 20, scenes: 6 }, { weeks: [], levels: [], goals: [], count: 4, rate: 71 }, 4),
      E.conclusionLine({ status: "NONE", value: null, scenes: 0 }, { weeks: [], levels: [], goals: [], count: 4, rate: null }, 4),
      E.conclusionLine({ status: "PREV", value: 30, scenes: null }, { weeks: [], levels: [], goals: [], count: 2, rate: 50 }, 2)].join("\n");
    ok(lines.includes("육성 전용 · 인사 평가에 쓰지 않습니다") && lines.includes("HR에는 회사 전체 집계만 갑니다") && lines.includes("Watson & Tharp(2014)"), "E13: 맨 아래 고지 3줄(육성 전용, HR에는 집계만, 기준 출처)");
    ok(LEADER_BANNED.every((w) => !lines.includes(w)), "E13·E1: 리더 리포트 문구에 '실패·90일·습관이 굳었·자리 잡·효과가 있다·유의' 없음");
  }

  /* ═════ 2. HR 집단 리포트 순수 계산 ═════ */
  let n = 0;
  const hp = (o: Partial<E.HrPlan> & { kind: "ACTIVE" | "GOAL" | "STOP" | "CHANGE" }, leader?: string): E.HrPlan => {
    const { kind, ...rest } = o;
    const ended = kind !== "ACTIVE";
    return {
      leaderId: leader ?? `L${n++}`, startedAt: T0, runDay: 8, endedDay: ended ? 60 : null, endedAt: ended ? at(60) : null,
      endKind: ended ? kind : null, state: ended ? (kind === "CHANGE" ? "CHANGED" : "DONE") : "RUN", active: !ended, levels: [{ day: 8, level: 1 }], startLevel: 1, ...rest,
    };
  };
  const rep = (ps: E.HrPlan[], t = 3, now = at(300)) => E.buildOrgEndReport(ps, [], t, "ALL", now);
  const cells = (r: E.OrgEndReport) => r.plans.cells.map((c) => (c.hidden ? "*" : c.value)).join(",") + "|" + (r.plans.total ?? "*");
  const mk = (a: number, g: number, s: number, c: number) => [...Array(a)].map(() => hp({ kind: "ACTIVE" })).concat([...Array(g)].map(() => hp({ kind: "GOAL" })), [...Array(s)].map(() => hp({ kind: "STOP" })), [...Array(c)].map(() => hp({ kind: "CHANGE" })));
  ok(cells(rep(mk(2, 1, 1, 0))) === "*,*,*,0|4", "E16: 진행 2·GOAL 1·STOP 1·바꿈 0 → 세 칸 '3명 미만', 바꿈 0, 합계 4");
  ok(cells(rep(mk(3, 2, 1, 0))) === "3,*,*,0|6", "E17: 진행 3·GOAL 2·STOP 1·바꿈 0 → GOAL·STOP 가림, 진행 3, 바꿈 0, 합계 6");
  ok(cells(rep(mk(4, 3, 2, 3))) === "4,*,*,3|12", "E17: 진행 4·GOAL 3·STOP 2·바꿈 3 → STOP 가림 + 보완 가림으로 GOAL(가장 작은 칸 중 앞쪽), 진행 4, 바꿈 3, 합계 12");
  {
    const two = [hp({ kind: "ACTIVE" }, "same"), hp({ kind: "GOAL" }, "same"), hp({ kind: "GOAL" }, "same"), hp({ kind: "GOAL" }, "x")];
    const r = rep(two);
    ok(r.plans.cells[1].hidden && r.plans.total === null && r.plans.totalHidden, "5-1 3번: 가림은 계획 수가 아니라 리더 수로(GOAL 계획 3개·리더 2명 → 가림, 합계 리더 2명 → 가림)");
  }
  {
    const g = (w: number) => hp({ kind: "GOAL", endedDay: 8 + 7 * w - 1 });
    const r = rep([g(6), g(8), g(9), g(14)]);
    ok(r.medianWeeks.goal.status === "OK" && r.medianWeeks.goal.value === 9, "E18: GOAL 실행 주수 6·8·9·14 → 중앙값 9주(8.5 올림)");
    ok(rep([g(6), g(8), g(9)]).medianWeeks.goal.value === 8 && rep([g(6), g(8)]).medianWeeks.goal.status === "HIDDEN", "E18: 3명이면 보이고 2명이면 가림");
    ok(!/min|max|dist|quart/i.test(JSON.stringify(r)), "E18: 최솟값·최댓값·분포 없음");
    ok(E.medianCeil([1, 2]) === 2 && E.medianCeil([5]) === 5 && E.medianCeil([]) === null, "중앙값: 짝수 개는 가운데 평균 올림");
  }
  {
    // 오늘 = 300일째. 실행 시작 8일째 → 182일 경과. 100일째 계획 = 오늘 기준 runDay 201.
    const ps = [hp({ kind: "GOAL", endedDay: 100 }), hp({ kind: "GOAL", endedDay: 150 }), hp({ kind: "GOAL", endedDay: 189 }), hp({ kind: "CHANGE" }), hp({ kind: "ACTIVE" }), hp({ kind: "ACTIVE", runDay: 201 })];
    const r = rep(ps);
    ok(r.reach26.status === "OK" && r.reach26.value === 60 && r.reach26.pendingExists, "E19: 182일 지난 5개 중 기간 안 GOAL 3 → 60%, 100일째 계획은 분모 제외, '아직 26주가 지나지 않은 계획' 표시");
    ok(!("pending" in r.reach26) && JSON.stringify(r.reach26).match(/\d+/g)!.join() === "60", "E19: 26주 안 지난 계획 개수는 보이지 않음");
    ok(rep([hp({ kind: "GOAL", endedDay: 190 }), hp({ kind: "GOAL", endedDay: 100 }), hp({ kind: "GOAL", endedDay: 100 })]).reach26.value === 67, "H2: 182일 넘어 마친 GOAL(190일째)은 분자 제외");
    ok(rep(ps.slice(0, 2)).reach26.status === "HIDDEN", "H2: 분모 리더 t 미만 → 집계 대기");
  }
  {
    const up = { levels: [{ day: 8, level: 1 }, { day: 30, level: 2 }, { day: 50, level: 3 }] };
    const down = { levels: [{ day: 8, level: 1 }, { day: 30, level: 3 }, { day: 50, level: 2 }] };
    const ps = [hp({ kind: "GOAL", ...up }), hp({ kind: "STOP", ...down }), hp({ kind: "ACTIVE", ...up }), hp({ kind: "ACTIVE" }), hp({ kind: "GOAL", startLevel: 3, levels: [{ day: 8, level: 3 }] })];
    const r = rep(ps);
    ok(r.level3.status === "OK" && r.level3.value === 75, "E20: 시작 수준 1인 4개 중 수준 3 도달 3개(낮춘 것 포함) → 75%, 시작 수준 3 계획은 분모 제외");
  }
  {
    const ps = mk(4, 0, 0, 0);
    ok(rep(ps, 5).plans.total === null && rep(ps, 5).plans.cells[0].hidden && rep(ps, 3).plans.total === 4, "E24: t=5면 리더 4명도 가림(t=3이면 보임)");
  }
  {
    const r = rep(mk(3, 3, 3, 3));
    const s = JSON.stringify(r);
    ok(r.smallGroupWarning && r.notices.some((x) => x.includes("집단이 작을수록 개인이 짐작될 수 있어요")) && r.notices.some((x) => x.includes("이 숫자로 리더를 평가하지 않습니다")), "E26: 안내 줄(작은 집단 경고, 평가에 쓰지 않음)을 늘 포함(Q3)");
    ok(r.periods.join() === "ALL,12M,6M", "E26: 기간 선택지는 고정 3개");
    ok(!/L\d+"|leaderId|rows/.test(s), "E22·E26: HR 출력에 리더 id·리더 행 없음");
    ok(HR_BANNED.every((w) => !s.includes(w)), "E22: HR 출력 문구에 금지어(목표 도달·관찰·기준선·연습 수준·유지 단계·지지자·흔들렸어요·다시 시작 등) 없음");
  }
  {
    const old = hp({ kind: "GOAL", endedAt: at(300) - 400 * DAY });
    const r12 = E.buildOrgEndReport([...mk(3, 0, 0, 0), old], [], 3, "12M", at(300));
    ok(r12.plans.cells[1].value === 0 && r12.plans.cells[0].value === 3 && E.buildOrgEndReport([...mk(3, 0, 0, 0), old], [], 3, "ALL", at(300)).plans.total === 4, "3절 기간: 마친 날이 기간 밖이면 빼고, 진행 중은 기간과 무관");
  }

  /* ═════ 3. DB: 가상 회사 ═════ */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T: any = await import("./growth-timetravel.mjs");
  const tdb = T.connect();
  const tag = crypto.randomBytes(4).toString("hex");
  const orgs: string[] = [];
  const fixture = async (name: string, leaders: string[]) => { const f = await T.createFixture(tdb, { tag: `${name}-${tag}`, leaders, orgName: `종료점검${name}-${tag}` }); orgs.push(f.org.id); return f as { org: { id: string }; hr: { id: string }; leaders: { id: string; name: string }[] }; };

  type PlanOpt = { runDay?: number | null; endedDay?: number | null; endKind?: string | null; state?: string; active?: boolean; levels?: R.LevelMark[]; startLevel?: number; baseline?: number | null; obsEndDay?: number | null; maintDay?: number | null; restartOf?: string | null; mode?: string; startedAt?: number };
  async function mkPlan(orgId: string, leaderId: string, o: PlanOpt = {}) {
    const startedAt = o.startedAt ?? T0, ended = o.endedDay != null;
    const h = await db.habit.create({
      data: {
        orgId, leaderId, startedAt: new Date(startedAt), oldB: "바로 답을 준다", newB: "답을 주기 전에 질문 먼저 하기", metric: "첫 반응이 질문", mode: o.mode ?? "count",
        state: o.state ?? (ended ? (o.endKind === "CHANGE" ? "CHANGED" : "DONE") : "RUN"), active: o.active ?? !ended,
        obsEndDay: o.obsEndDay === undefined ? 7 : o.obsEndDay, baseline: o.baseline === undefined ? 20 : o.baseline, runDay: o.runDay === undefined ? 8 : o.runDay, startLevel: o.startLevel ?? 1,
        levels: o.levels ?? (o.runDay === null ? [] : [{ day: o.runDay ?? 8, level: 1 }]), maintDay: o.maintDay ?? null, restartOf: o.restartOf ?? null,
        endedDay: o.endedDay ?? null, endedAt: ended ? new Date(R.dayStartMs(startedAt, o.endedDay!) + 12 * 36e5) : null, endKind: o.endKind ?? null,
      },
    });
    await db.habitTarget.createMany({ data: [30, 50, 70].map((v, i) => ({ orgId, leaderId, habitId: h.id, level: i + 1, kind: "pct", value: v, fromDay: 1, recKind: "pct", recValue: v })) });
    return h;
  }
  async function putLogs(habitId: string, xs: R.DayLog[]) { await T.putLogs(tdb, habitId, xs.map((l) => ({ ...l, note: "메모는 읽지 않음" }))); }
  // 회차 하나: 초대 asked명, 응답 values.length명(각자 3문항 값)
  async function round(orgId: string, leaderId: string, no: number, sentAt: number, asked: number, values: [number, number, number][]) {
    return db.pulseRound.create({
      data: {
        orgId, leaderId, no, sentAt: new Date(sentAt),
        invites: { create: Array.from({ length: asked }, (_, i) => ({ email: `t${i}-${no}-${crypto.randomBytes(3).toString("hex")}@example.com`, token: crypto.randomBytes(16).toString("hex"), submittedAt: i < values.length ? new Date(sentAt + DAY) : null })) },
        answers: { create: values.flatMap((v) => v.map((value, q) => ({ q: q + 1, value }))) },
      },
    });
  }

  try {
    /* 리더 리포트 DB */
    const A = await fixture("A", ["가상리더가", "가상리더나"]);
    const B = await fixture("B", ["다른회사리더"]);
    const [LA, LA2] = A.leaders;
    const h = await mkPlan(A.org.id, LA.id, { endedDay: 29, endKind: "STOP" });
    await putLogs(h.id, E2LOGS);
    const NOW = at(52);
    const r = await E.leaderEndReport(A.org.id, LA.id, h.id, NOW);
    ok(r && r.head.newB === "답을 주기 전에 질문 먼저 하기" && r.head.endKind === "STOP" && r.head.totalDays === 29 && r.head.obsDays === 7 && r.head.runWeeks === 4, "E1(DB): 머리에 새 행동·마친 방식·기간(총일수·관찰 일수·실행 주수)");
    ok(r && r.levels[0].rate === 70 && r.levels[0].pending === 1 && r.weeks[1].rate === null && r.baseline.value === 20 && r.baseline.scenes === 6, "E2(DB): 수준 1 성공률 70%, 보류 1, 두 번째 주 '-', 기준선 20% · 장면 6건");
    ok(r && !JSON.stringify(r).includes("메모는 읽지 않음"), "리더 리포트 응답에 기록 메모 없음");
    ok(r && r.checks.auto === false, "E12(DB): STOP으로 마침 → 자동 확인 없음");

    // E10(DB): 전(시작 −3일, 응답 4/5)과 후(마친 +2일, 응답 4/5, 14일 지나 열림)
    const endAt = R.dayStartMs(T0, 29) + 12 * 36e5;
    await round(A.org.id, LA.id, 1, T0 - 3 * DAY, 5, [[3, 3, 3], [3, 2, 3], [4, 3, 3], [3, 3, 3]]);
    await round(A.org.id, LA.id, 2, endAt + 2 * DAY, 5, [[4, 4, 3], [4, 3, 4], [3, 4, 4], [4, 3, 3]]);
    const r10 = (await E.leaderEndReport(A.org.id, LA.id, h.id, endAt + 20 * DAY))!;
    const pv = r10.pulse;
    ok(pv.reason === "OK" && "avg" in pv.pre && pv.pre.avg === 3 && "avg" in pv.post && pv.post.avg === 3.6 && pv.diff?.avg === 0.6 && "done" in pv.post && pv.post.done === 4 && pv.post.asked === 5, "E10(DB): 전 3.0 · 후 3.6 · 차이 +0.6, 응답 4명(초대 5명 중)");
    ok(r10.pulseNotes.some((x) => x.includes("같은 응답자끼리 비교한 것이 아니에요")) && r10.pulseNotes.some((x) => x.includes("계획 때문이라고 단정할 수 없어요")), "E10(DB): '같은 응답자끼리 비교한 것이 아니에요', '계획 때문이라고 단정할 수 없어요'");
    ok(!/"value"|email|token|submittedAt/.test(JSON.stringify(pv)), "E10(DB): 개별 응답·팀원 이메일·응답 시각 없음");
    const r11 = (await E.leaderEndReport(A.org.id, LA.id, h.id, endAt + 5 * DAY))!;
    ok(r11.pulse.reason === "WAITING" && r11.pulse.diff === null, "E11(DB): 마친 +2일 회차가 아직 안 열림(4/5, 14일 전) → WAITING");

    // E12(DB): GOAL로 마친 계획의 확인 일정과 다시 시작 링크
    const g = await mkPlan(A.org.id, LA2.id, { endedDay: 50, endKind: "GOAL", maintDay: 29, levels: [{ day: 8, level: 3 }] });
    const re = await mkPlan(A.org.id, LA2.id, { restartOf: g.id, runDay: 1, obsEndDay: 0, baseline: 20, startedAt: at(80) });
    for (const [i, d] of [28, 56, 84].entries()) await db.habitCheck.create({ data: { orgId: A.org.id, leaderId: LA2.id, habitId: g.id, round: i + 1, dueDay: 50 + d, answer: i === 0 ? "SHAKY" : null, restartId: i === 0 ? re.id : null } });
    const r12 = (await E.leaderEndReport(A.org.id, LA2.id, g.id, at(80)))!;
    ok(r12.checks.auto && r12.checks.rows.map((c) => c.status).join() === "SHAKY,SCHEDULED,SCHEDULED" && r12.checks.rows[0].restartId === re.id && r12.checks.rows[0].restartDate === R.kstDate(at(80)), "E12(DB): 흔들렸어요 + 다시 시작 날짜·링크, 나머지 예정");

    // E15: 다른 리더·다른 회사·HR id로는 없음. 바꿈·진행 중 계획은 리포트 없음.
    ok((await E.leaderEndReport(A.org.id, LA2.id, h.id, NOW)) === null, "E15: 같은 회사 다른 리더 → 없음");
    ok((await E.leaderEndReport(B.org.id, B.leaders[0].id, h.id, NOW)) === null && (await E.leaderEndReport(B.org.id, LA.id, h.id, NOW)) === null, "E15: 다른 회사 리더·다른 회사 orgId → 없음");
    ok((await E.leaderEndReport(A.org.id, A.hr.id, h.id, NOW)) === null, "E15: HR id로 리더 리포트 요청 → 없음");
    const ch = await mkPlan(A.org.id, LA.id, { endedDay: 20, endKind: "CHANGE" });
    ok((await E.leaderEndReport(A.org.id, LA.id, ch.id, NOW)) === null && (await E.leaderEndReport(A.org.id, LA.id, re.id, NOW)) === null, "2-1: 바꿈·진행 중 계획은 리포트 없음");

    /* HR 리포트 DB */
    const H = await fixture("H", ["가1", "가2", "가3", "가4", "가5", "가6"]);
    const [h1, h2, h3, h4, h5, h6] = H.leaders;
    const HNOW = at(120);
    await mkPlan(H.org.id, h1.id); await mkPlan(H.org.id, h2.id);
    const gp = await mkPlan(H.org.id, h3.id, { endedDay: 70, endKind: "GOAL" });
    const sp = await mkPlan(H.org.id, h4.id, { endedDay: 60, endKind: "STOP" });
    await mkPlan(H.org.id, h5.id, { runDay: null, endedDay: 10, endKind: "CHANGE", obsEndDay: null }); // 시작 전 바꿈 → 세지 않음
    await db.habit.create({ data: { orgId: H.org.id, leaderId: h6.id, oldB: "o", newB: "이전 행동", metric: "m", startedAt: new Date(T0), state: "LEGACY", runDay: 3 } }); // 이전 방식 → 세지 않음
    const hr = await E.orgEndReport(H.org.id, "ALL", HNOW);
    ok(cells(hr) === "*,*,*,0|4", "E16(DB): 진행 2·GOAL 1·STOP 1 → 세 칸 '3명 미만', 바꿈 0, 합계 4(시작 전 바꿈·이전 방식 제외)");

    // E21: 다시 시작한 계획 3개를 더해도 숫자가 같다
    await mkPlan(H.org.id, h3.id, { restartOf: gp.id, runDay: 1, obsEndDay: 0, startedAt: at(100) });
    await mkPlan(H.org.id, h4.id, { restartOf: sp.id, runDay: 1, obsEndDay: 0, startedAt: at(70), endedDay: 30, endKind: "GOAL" });
    await mkPlan(H.org.id, h4.id, { restartOf: sp.id, runDay: 1, obsEndDay: 0, startedAt: at(70), endedDay: 10, endKind: "STOP", levels: [{ day: 1, level: 3 }] });
    ok(JSON.stringify(await E.orgEndReport(H.org.id, "ALL", HNOW)) === JSON.stringify(hr), "E21(DB): 다시 시작한 계획 3개를 더해도 H1~H5가 그대로");

    // E23: 마친 첫 계획 리더 3명, 전 응답 12(4·4·4), 후 응답 11(4·4·3), 전 평균 3.0, 후 평균 3.6
    const P = await fixture("P", ["펄1", "펄2", "펄3", "펄4"]);
    const post = [[4, 4, 4], [4, 4, 4], [4, 4, 3], [3, 3, 3], [4, 4, 4], [4, 3, 3], [4, 3, 3], [4, 4, 4], [3, 3, 3], [4, 3, 4], [4, 3, 4]] as [number, number, number][];
    const split = [post.slice(0, 4), post.slice(4, 8), post.slice(8)];
    for (const [i, L] of P.leaders.slice(0, 3).entries()) {
      await mkPlan(P.org.id, L.id, { endedDay: 60, endKind: i === 0 ? "STOP" : "GOAL" });
      await round(P.org.id, L.id, 1, T0 - 3 * DAY, 5, Array.from({ length: 4 }, () => [3, 3, 3]));
      await round(P.org.id, L.id, 2, R.dayStartMs(T0, 60) + 2 * DAY, 5, split[i]);
    }
    // 4번째 리더: 전 회차만(후 회차 대기)
    await mkPlan(P.org.id, P.leaders[3].id, { endedDay: 85, endKind: "GOAL" });
    await round(P.org.id, P.leaders[3].id, 1, T0, 4, Array.from({ length: 3 }, () => [5, 5, 5]));
    const PNOW = at(90);
    const pr = (await E.orgEndReport(P.org.id, "ALL", PNOW)).pulse;
    ok(pr.status === "OK" && pr.leaders === 3 && pr.pre.avg === 3 && pr.post.avg === 3.6 && pr.diff.avg === 0.6 && pr.preN === 12 && pr.postN === 11 && pr.waiting, "E23(DB): 비교 리더 3명, 전 3.0, 후 3.6, 차이 +0.6, 응답 12·11, 후 회차 기다리는 리더 있음(수 없이)");
    ok(!/leaderId|min|max|up|down|rank/i.test(Object.keys(pr).join()), "E23(DB): 리더별 차이·늘어난/줄어든 리더 수·최솟값·최댓값 없음");
    await db.pulseRound.deleteMany({ where: { orgId: P.org.id, leaderId: P.leaders[2].id } });
    ok((await E.orgEndReport(P.org.id, "ALL", PNOW)).pulse.status === "HIDDEN", "E23(DB): 비교 리더 2명이면 전부 가림");

    // E24(DB): minRaters 5
    const Q = await fixture("Q", ["오1", "오2", "오3", "오4"]);
    for (const L of Q.leaders) await mkPlan(Q.org.id, L.id);
    ok((await E.orgEndReport(Q.org.id, "ALL", HNOW)).plans.total === 4, "E24(DB): minRaters 3 → 리더 4명 보임");
    await db.organization.update({ where: { id: Q.org.id }, data: { minRaters: 5 } });
    const q5 = await E.orgEndReport(Q.org.id, "ALL", HNOW);
    ok(q5.t === 5 && q5.plans.total === null && q5.plans.cells[0].hidden, "E24(DB): minRaters 5 → 가림 기준 5명(리더 4명 가림)");

    // E25: 다른 회사 id로는 0건, HR 출력에 리더 id·이름 없음
    const empty = await E.orgEndReport(B.org.id, "ALL", HNOW);
    ok(empty.plans.total === 0 && empty.plans.cells.every((c) => c.value === 0) && empty.pulse.status === "EMPTY" && empty.reach26.status === "EMPTY", "E25: 계획이 없는 회사 → 0건(다른 회사 데이터 섞이지 않음)");
    const hs = JSON.stringify(hr) + JSON.stringify(await E.orgEndReport(P.org.id, "ALL", PNOW));
    ok([...H.leaders, ...P.leaders].every((l) => !hs.includes(l.id) && !hs.includes(l.name)) && !hs.includes(gp.id), "E22(DB): HR 출력에 리더 id·이름·계획 id 없음");
  } finally {
    for (const id of orgs) await T.cleanOrg(tdb, id);
    await tdb.$disconnect();
  }
  ok((await db.organization.count({ where: { id: { in: orgs } } })) === 0, "정리: 가상 회사 모두 지움");

  /* ═════ 4. 코드 확인(E25) ═════ */
  const strip = (t: string) => t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const src = strip(fs.readFileSync(path.join(__dirname, "../src/lib/end-report.ts"), "utf8"));
  const hrSrc = src.slice(src.indexOf("export async function orgEndReport"));
  ok(!/note|habitAbc|habitCheck|checks|supporter|contract|rewardMenu|chatMessage|selfPraise|\bevents\b|\blogs\b/i.test(hrSrc), "E25: HR 집계 조회가 기록 메모·ABC·확인 답·지지자·계약·보상·코칭 대화·기록을 읽지 않음");
  const calls = [...src.matchAll(/db\.(\w+)\.(findMany|findFirst|findUniqueOrThrow|count)\(\{\s*where:\s*\{([^}]*)/g)];
  ok(calls.length >= 6 && calls.every((m) => /\borgId\b|id: orgId/.test(m[3])), `E25: 모든 DB 조회(${calls.length}곳)에 orgId 조건`);
  ok(!/\$queryRaw|\$executeRaw/.test(src), "원시 SQL 없음");
  const logSel = src.slice(src.indexOf("logs: { select"), src.indexOf("logs: { select") + 120);
  ok(!/note/.test(logSel), "리더 리포트도 기록 메모(note)는 고르지 않음");
  const growSrc = strip(fs.readFileSync(path.join(__dirname, "../src/lib/growth.ts"), "utf8"));
  const recordFn = growSrc.slice(growSrc.indexOf("export async function record("), growSrc.indexOf("/* ───────── ABC"));
  ok(/if \(!h \|\| !h\.active\) return fail/.test(recordFn), "Q5: 마친 계획(active=false)에는 기록을 남기거나 고칠 수 없음(record)");

  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
