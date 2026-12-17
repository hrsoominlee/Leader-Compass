// 성장 계획 규칙·저장 점검(DB 사용, AI 없음). 기획서 docs/specs/2026-12-09-growth-plan-8steps.md 10장 수락 기준 중 서버에서 확인할 수 있는 것.
// 실행: cd app && npm run check:growth
// 날짜는 시계를 바꾸지 않고 함수에 now를 넘겨 옮긴다(계획 시작 = 2026-01-05(월) 12:00 KST = 1일째).
// 가상 회사를 만들어 확인하고 끝에 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import * as R from "../src/lib/growth-rules";
import * as G from "../src/lib/growth";
import * as S from "../src/lib/supporter";
import { orgReport } from "../src/lib/report";
import { orgPulsePrePost } from "../src/lib/pulse";
import { habitLine } from "../src/lib/coach";
import * as SG from "../src/lib/grow-suggest";
import { leaderDiagnostics } from "../src/lib/diag-scores";

process.env.SUPPORTER_HMAC_KEY ||= "check-only-key";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const DAY = R.DAY;
const T0 = Date.UTC(2026, 0, 5, 3, 0); // 2026-01-05(월) 12:00 KST
const at = (d: number, h = 12) => T0 + (d - 1) * DAY + (h - 12) * 36e5;
const BANNED = ["의지", "게으", "실패자", "노력이 부족"];

type Row = [day: number, done: number, miss: number, kind?: string, level?: number | null, none?: boolean];
async function putLogs(habitId: string, rows: Row[]) {
  for (const [day, done, miss, kind = "RUN", level = 1, none = false] of rows) {
    const data = { done, miss, none, kind, level: kind === "RUN" ? level : null };
    await db.habitLog.upsert({ where: { habitId_day: { habitId, day } }, create: { habitId, day, ...data }, update: data });
  }
}
// W주차 날짜별 [했어요, 못 했어요]
const wk = (w: number, xs: [number, number][], level = 1, kind = "RUN"): Row[] => xs.map(([d, m], i) => [R.weekFirst(w) + i, d, m, kind, level]);

const goalBase = { oldB: "팀원이 문제를 가져오면 바로 해결책을 준다", newB: "답을 주기 전에 질문 먼저 하기", metric: "첫 반응이 질문이었는지", situation: "1:1 면담" };
const pctGoals = (a: number, b: number, c: number) => [{ kind: "pct", value: a }, { kind: "pct", value: b }, { kind: "pct", value: c }];
const planBase = { cues: ["면담 메모 맨 위에 물음표"], selfTalk: "먼저 물어보자", incompatible: true, breakAction: "펜을 내려놓고 질문하기", level1Sits: ["주간 1:1"], rewardMenu: [{ points: 3, label: "커피 1잔" }] };

async function main() {
  /* ───── 1. 순수 규칙 ───── */
  ok(R.planDay(T0, at(1)) === 1 && R.planDay(T0, at(2, 0.5)) === 2 && R.planDay(T0, at(1, 23.9)) === 1, "N일째: 한국 자정에 바뀜(24시간 경과 기준 아님)");
  ok(R.planDay(Date.UTC(2026, 0, 5, 14, 30), Date.UTC(2026, 0, 5, 15, 30)) === 2, "N일째: 23:30 KST 시작 → 한 시간 뒤(다음 날 0:30)는 2일째");
  ok(R.weekOf(1) === 1 && R.weekOf(7) === 1 && R.weekOf(15) === 3 && R.weekOf(91) === 13 && R.weekOf(92) === 14, "W주차 = (7W−6)~7W일째, 92일째는 14주차(G17 달력 줄)");
  ok(R.weekEnded(1, 8) && !R.weekEnded(1, 7), "끝난 주: 7W+1일째부터");
  const o = (xs: [number, number, number][]) => xs.map(([day, done, miss]) => ({ day, done, miss, none: false, kind: "OBS", level: null }));
  // G7: 1~5일째 새 행동 1일, 예전처럼 4일
  const g7 = o([[1, 1, 0], [2, 0, 1], [3, 0, 1], [4, 0, 1], [5, 0, 1]]);
  ok(R.observationEnd(g7, 7) === null && R.scenes(g7) === 5, "G7 순수: 7일째에는 장면 5건이어도 관찰 끝이 아님");
  ok(R.observationEnd(g7, 8) === 7 && R.baselineOf(g7, 7).baseline === 20, "G7 순수: 8일째 → E=7, 기준선 20%");
  ok(R.observationEnd(o([[1, 1, 0], [2, 1, 1], [10, 0, 2]]), 11) === 10, "관찰 끝: 10일째에 5건째 → E=10");
  const g8 = o([[1, 1, 0], [2, 0, 1], [3, 0, 1]]);
  ok(R.observationEnd(g8, 21) === null && R.observationEnd(g8, 22) === 21, "G8 순수: 장면 3건 → 21일째 잠김, 22일째 E=21");
  ok(R.observationEnd(o([[1, 2, 0], [2, 2, 0], [4, 1, 1]]), 6) === null, "G8 순수: 4일째까지 6건이어도 6일째는 잠김(7일 최소)");
  ok(R.baselineOf(o([[1, 0, 0]]), 21).baseline === null, "판정 장면 0이면 기준선 없음");
  // G11
  const rec = (b: number | null) => R.recommendTargets(b).goals.map(R.goalShort).join("/");
  ok(rec(20) === "30%/50%/70%", "G11: 기준선 20% → 30/50/70");
  ok(rec(45) === "60%/65%/70%", "G11: 기준선 45% → 60/65/70");
  ok(rec(0) === "1번/35%/70%" && rec(null) === "1번/35%/70%", "G11: 기준선 0%·없음 → 한 주 1번 / 35% / 70%");
  ok(rec(65) === "70%/70%/70%" && !R.recommendTargets(65).high, "G1 추천 70% 이상이면 G1·G2 모두 70%");
  ok(R.recommendTargets(75).high, "G11: 기준선 75% → 70% 이상 안내(high)");
  ok(R.validateGoal({ kind: "pct", value: 10 }, "day") === null && R.validateGoal({ kind: "pct", value: 12 }, "day") !== null && R.validateGoal({ kind: "count", value: 8 }, "day") !== null && R.validateGoal({ kind: "count", value: 99 }, "count") === null, "목표 범위: % 5 단위 5~100, 횟수 일 기록 1~7·횟수 기록 1~99(하한 규칙 없음)");
  // 판정
  ok(R.judge({ done: 4, miss: 1, judgedDays: 5 }, { kind: "pct", value: 70 }) === "MET", "판정: 일 기록 4·1 → 80% 충족");
  ok(R.judge({ done: 2, miss: 0, judgedDays: 2 }, { kind: "pct", value: 10 }) === "PENDING", "판정: 판정일 2일 → 보류");
  ok(R.weekStat(wk(1, [[2, 1], [1, 2], [3, 0]]).map(([day, done, miss]) => ({ day, done, miss, none: false, kind: "RUN", level: 1 })), 1).rate === 67, "G30 순수: 횟수 기록 월 2·1, 화 1·2, 수 3·0 → 67%");
  ok(R.judge({ done: 1, miss: 0, judgedDays: 1 }, { kind: "count", value: 1 }) === "MET" && R.judge({ done: 0, miss: 3, judgedDays: 3 }, { kind: "count", value: 1 }) === "MISSED", "판정: 횟수 목표는 판정일과 관계없이 n번이면 충족");
  ok(R.judge({ done: 2, miss: 1, judgedDays: 3 }, { kind: "pct", value: 70 }) === "MISSED", "판정: 67% < 70% 미달");
  // 유지 끝 판정식
  const mr = (js: R.Judgment[]) => { const met = js.filter((j) => j === "MET").length, judged = js.filter((j) => j !== "PENDING").length; return judged >= 2 && met * 4 >= judged * 3; };
  ok(mr(["MET", "MET", "MISSED", "MET"]) && mr(["MET", "PENDING", "PENDING", "MET"]) && !mr(["MET", "MISSED", "MISSED", "MET"]) && !mr(["MET", "PENDING", "PENDING", "PENDING"]), "유지 끝 판정식 예시 4개(3/4, 2/2, 2/4, 1/1)");
  // 횟수 기록 버튼
  let c = R.applyLogOp("count", null, "done")!; c = R.applyLogOp("count", c, "done")!; c = R.applyLogOp("count", c, "miss")!;
  ok(c.done === 2 && c.miss === 1 && R.applyLogOp("count", c, "none") === null && R.applyLogOp("count", c, "done-1")!.done === 1, "G29 순수: +1 두 번·+1 한 번, 횟수 있으면 상황 없음 꺼짐, −1");
  ok(R.applyLogOp("count", null, "none")!.none && R.applyLogOp("count", null, "miss-1") === null, "횟수 기록: 0에서 상황 없음 가능, 0에서 −1 불가");
  ok(!R.canRecordDay(5, 7) && R.canRecordDay(6, 7) && R.canRecordDay(7, 7), "오늘·어제만 기록(그제 불가)");
  // 마친 뒤 확인
  ok(R.activeCheck(50, "GOAL", 77, {}) === null && R.activeCheck(50, "GOAL", 78, {})?.round === 1, "G35 순수: 마친 날+27 카드 없음, +28 1회차");
  ok(R.activeCheck(50, "GOAL", 106, {})?.round === 2 && R.activeCheck(50, "GOAL", 134, {})?.round === 3 && R.activeCheck(50, "GOAL", 162, {}) === null, "G35 순수: +56 2회차(앞 회차 안 답해도 새 회차만), +84 3회차, +112 없음");
  ok(R.activeCheck(50, "STOP", 78, {}) === null && R.activeCheck(50, "GOAL", 80, { 1: true }) === null, "G35 순수: 여기서 마침은 확인 없음, 답한 회차는 사라짐");
  // G34 알림(순수)
  const mon0 = R.kstDayIndex(T0) * DAY - R.KST, tue0 = mon0 + DAY;
  const pl = (state: string) => ({ state, situation: "주간회의", newB: "회의에서 내 의견은 마지막에 말하기", selfTalk: "", cueTimes: [{ dow: 1, time: "10:00" }] });
  const on = { cueOn: true, dayEndOn: true, dayEndTime: "18:00" };
  const r1 = R.remindersFor(pl("RUN"), on, mon0, true);
  ok(r1.length === 1 && r1[0].kind === "CUE" && r1[0].at === mon0 + (9 * 60 + 50) * 6e4 && r1[0].text === "오늘 주간회의에서 할 행동: 회의에서 내 의견은 마지막에 말하기", "G34: 월 10:00 상황 → 월요일 09:50 상황 직전 알림 1건");
  ok(!R.remindersFor(pl("OBSERVE"), on, mon0, true).length && !R.remindersFor(pl("MAINTAIN"), on, mon0, true).some((x) => x.kind === "CUE"), "G34: 관찰 중·유지 단계에는 상황 직전 알림 없음");
  ok(!R.remindersFor(pl("RUN"), on, tue0, true).length && R.remindersFor(pl("RUN"), on, tue0, false).filter((x) => x.kind === "DAY_END" && x.at === tue0 + 18 * 36e5).length === 1, "G34: 하루 끝 18:00, 그날 기록 있으면 없음 / 없으면 1건");
  const wkDays = [0, 1, 2, 3, 4, 5, 6].map((i) => R.remindersFor(pl("MAINTAIN"), on, mon0 + i * DAY, false).some((x) => x.kind === "DAY_END"));
  ok(wkDays.join() === "true,false,true,false,true,false,false", "G34: 유지 단계 하루 끝 알림은 월·수·금만");
  ok([...r1, ...R.remindersFor(pl("RUN"), on, tue0, false)].every((x) => !/수준|목표|성공률|점/.test(x.text)), "G34: 알림 문구에 연습 수준·목표·성공률·점수 없음");
  ok(!R.remindersFor(pl("RUN"), { ...on, cueOn: false, dayEndOn: false }, mon0, false).length, "두 알림을 각각 끌 수 있음");
  // 지지자 메일(순수)
  ok(R.supporterWeekDue({ state: "RUN", runDay: 8 }, 7 * 3 + 2, 10, null, 9) === 3 && R.supporterWeekDue({ state: "RUN", runDay: 8 }, 7 * 3 + 2, 8, 2, 9) === null, "지지자: W주차는 7W+2일째 09:00 이후, 그 전이면 지난번 주");
  ok(R.supporterWeekDue({ state: "OBSERVE", runDay: null }, 30, 10, null, 1) === null && R.supporterWeekDue({ state: "DONE", runDay: 8 }, 30, 10, null, 9) === null, "지지자: 관찰 중·마친 뒤에는 없음");
  ok(R.cleanName("김지원 https://evil.example 010") === "김지원 010" && R.cleanName("a".repeat(40)).length === 20 && R.cleanName("x@y.com") === "", "이름 칸: 주소 제거, 20자");

  ok(R.isRewardKind("GIFT") && R.isRewardKind("ENJOY") && !R.isRewardKind("WORK") && !R.isRewardKind(""), "G36 순수: 보상 종류는 GIFT·ENJOY만");
  ok(R.cleanPraise("  말을   아꼈다.\n잘했어.  ") === "말을 아꼈다. 잘했어." && R.cleanPraise("가".repeat(40)) === "가".repeat(40) && R.cleanPraise("가".repeat(41)) === null && R.cleanPraise(undefined) === "" && R.cleanPraise("<b>잘했어</b>") === "b 잘했어 /b", "G36 순수: 칭찬 한 줄은 공백 정리·꺾쇠 제거, 40자 이내(41자 거절)");

  /* ───── 2. DB: 가상 회사 ───── */
  const tag = crypto.randomBytes(4).toString("hex");
  const orgs: string[] = [];
  const mkOrg = async (n: string) => { const x = await db.organization.create({ data: { name: `성장점검${n}-${tag}` } }); orgs.push(x.id); return x; };
  const mkLeader = async (orgId: string, n: string) => { const u = await db.user.create({ data: { orgId, email: `${n}-${tag}@example.com`, name: n, role: "LEADER" } }); return { id: u.id, orgId, name: n }; };
  try {
    const A = await mkOrg("A"), B = await mkOrg("B");
    const hrA = await db.user.create({ data: { orgId: A.id, email: `hr-${tag}@example.com`, name: "가상HR", role: "HR" } });

    // 관찰부터 실행까지 만든다(1~5일째 장면 5건 → 8일째 기준선 20%, 패턴·계획, 8일째 시작).
    async function running(who: G.Who, o: { mode?: string; goals?: { kind: string; value: number }[]; level?: number; menu?: { points: number; label: string }[] } = {}) {
      const r = await G.confirmGoal(who, { ...goalBase, mode: o.mode ?? "day" }, at(1));
      if (!r.ok) throw new Error(r.error);
      await putLogs(r.id, [[1, 1, 0, "OBS"], [2, 0, 1, "OBS"], [3, 0, 1, "OBS"], [4, 0, 1, "OBS"], [5, 0, 1, "OBS"]]);
      await G.activePlan(who, at(8));
      const p1 = await G.confirmPattern(who, { a: "보고가 길어질 때", b: "바로 답을 줌", c: "회의가 빨리 끝남", chain: ["보고 시작", "답답함", "답을 줌"], breakAt: 1, breakAction: "질문 하나 하기" }, at(8));
      const p2 = await G.savePlan(who, { ...planBase, goals: o.goals ?? pctGoals(30, 50, 70), rewardMenu: o.menu ?? planBase.rewardMenu }, at(8));
      const p3 = await G.startRun(who, undefined, true, at(8));
      if (!p1.ok || !p2.ok || !p3.ok) throw new Error(JSON.stringify([p1, p2, p3]));
      if (o.level && o.level !== 1) await db.habit.update({ where: { id: r.id }, data: { levels: [{ day: 8, level: o.level }] } });
      return r.id;
    }
    const view = (who: G.Who, d: number, h = 12) => G.planView(who, at(d, h));

    /* G3, G4 */
    const L1 = await mkLeader(A.id, "가상리더하나");
    const g3 = await G.confirmGoal(L1, { ...goalBase, newB: "", mode: "day" }, at(1));
    ok(!g3.ok && g3.field === "newB" && !(await db.habit.count({ where: { leaderId: L1.id } })), "G3: 새 행동이 비면 계획이 만들어지지 않고 칸 안내");
    ok(!(await G.confirmGoal(L1, { ...goalBase, mode: "" }, at(1))).ok, "상황 빈도(기록 방식)를 고르지 않으면 시작 안 됨");
    const g4 = await G.confirmGoal(L1, { ...goalBase, mode: "day", cueTimes: [{ dow: 1, time: "10:00" }, { dow: 2, time: "9:00" }, { dow: 3, time: "11:00" }, { dow: 4, time: "11:00" }] }, at(1));
    ok(g4.ok, "G4: 목표 확정하고 관찰 시작");
    let v = (await view(L1, 1))!;
    ok(v.plan.state === "OBSERVE" && v.steps!.steps.join() === "done,now,locked,locked,locked,locked,locked,locked", "G4: 단계 1 ✓, 2 지금, 3~8 잠김");
    ok(v.observation!.scenes === 0 && v.observation!.latestOpen === "2026-01-26", "G4: 장면 0/5건, 3단계 늦어도 22일째(2026-01-26)에 열림");
    ok(v.plan.cueTimes.length === 3, "상황 요일·시각은 최대 3개");
    ok(!(await G.confirmGoal(L1, { ...goalBase, mode: "day" }, at(1))).ok, "진행 중 계획이 있으면 새 계획 불가(한 번에 하나)");
    ok((await G.confirmGoal(await mkLeader(A.id, "힌트리더"), { ...goalBase, newB: "소통하기", mode: "day" }, at(1)) as { hint?: boolean }).hint === true, "새 행동이 '소통하기'뿐이면 막지 않고 힌트");

    /* G5, G6 */
    let rr = await G.record(L1, { op: "done" }, at(1));
    ok(rr.ok && rr.kind === "OBS" && rr.points === null && rr.gained === 0, "G6: 관찰 중 새 행동이 나왔어요 → 포인트 없음");
    ok((await G.addAbc(L1, { when: "pm", a: "보고가 길어질 때", b: "바로 답을 줌", c: "회의가 빨리 끝남" }, at(1))).ok, "G5: ABC 저장");
    ok(!(await G.addAbc(L1, { when: "pm", a: "", b: "x", c: "y" }, at(1))).ok, "ABC 필수 칸(A) 비면 저장 안 됨");
    const abc = (await G.abcList(L1, undefined, at(1)))!;
    ok(abc.rows.length === 1 && abc.chips.a.includes("보고가 길어질 때") && !abc.chips.a.includes(goalBase.oldB) && !abc.chips.b.includes(goalBase.oldB), "G5: A 칩에 방금 쓴 문장, 은행 후보 문장은 칩에 없음");
    ok(((await G.addAbc(L1, { when: "am", a: "답답했다", b: "x", c: "y" }, at(1))) as { emotionOnly?: boolean }).emotionOnly === true, "A에 감정만 적으면 힌트(막지 않음)");

    /* G7 */
    const L7 = await mkLeader(A.id, "가상리더칠");
    const p7 = await G.confirmGoal(L7, { ...goalBase, mode: "day" }, at(1));
    if (!p7.ok) throw new Error("p7");
    await putLogs(p7.id, [[1, 1, 0, "OBS"], [2, 0, 1, "OBS"], [3, 0, 1, "OBS"], [4, 0, 1, "OBS"], [5, 0, 1, "OBS"]]);
    v = (await view(L7, 7))!;
    ok(v.steps!.now === 2 && v.steps!.steps[2] === "locked" && v.observation!.scenes === 5, "G7: 7일째 2단계 지금, 장면 5/5건, 3단계 잠김");
    v = (await view(L7, 8))!;
    ok(v.steps!.now === 3 && v.observation!.end === 7 && v.observation!.scenes === 5 && v.plan.baseline === 20, "G7: 8일째 3단계 지금, 관찰 7일 · 판정 장면 5건 · 기준선 20%");
    await G.record(L7, { op: "done" }, at(9));
    v = (await view(L7, 9))!;
    ok(v.plan.baseline === 20 && v.plan.obsEndDay === 7, "G7: 9일째 새 행동을 더 기록해도 기준선 20% 고정");
    ok(v.recommend.goals.map(R.goalShort).join("/") === "30%/50%/70%", "G11: 기준선 20% → 4단계 추천 30/50/70");

    /* G8 */
    const L8 = await mkLeader(A.id, "가상리더팔");
    const p8 = await G.confirmGoal(L8, { ...goalBase, mode: "day" }, at(1));
    if (!p8.ok) throw new Error("p8");
    await putLogs(p8.id, [[1, 1, 0, "OBS"], [2, 0, 1, "OBS"], [3, 0, 1, "OBS"]]);
    ok((await view(L8, 21))!.steps!.steps[2] === "locked", "G8: 장면 3건, 21일째 3단계 잠김");
    v = (await view(L8, 22))!;
    ok(v.steps!.steps[2] === "now" && v.observation!.end === 21 && v.observation!.few === true, "G8: 22일째 열림 + 장면 3건 안내(5건 미만)");
    const L8b = await mkLeader(A.id, "가상리더팔비");
    const p8b = await G.confirmGoal(L8b, { ...goalBase, mode: "day" }, at(1));
    if (!p8b.ok) throw new Error("p8b");
    await putLogs(p8b.id, [[1, 2, 0, "OBS"], [2, 1, 1, "OBS"], [4, 1, 1, "OBS"]]);
    ok((await view(L8b, 6))!.steps!.steps[2] === "locked", "G8: 4일째까지 6건이어도 6일째 잠김(7일 최소)");

    /* G9, G10 */
    ok(!(await G.confirmPattern(L8, { a: "a", b: "b", c: "c", chain: ["하나", "둘"], breakAt: 0, breakAction: "x" }, at(22))).ok, "G9: 사슬 고리 2개면 패턴 확정 안 됨");
    ok(R.patternSummary([{ kind: "OBS", when: "am", a: "보고가 길 때", b: "b", c: "c" }, { kind: "OBS", when: "pm", a: "보고가 길 때 ", b: "b", c: "c" }, { kind: "OBS", when: "pm", a: "다른 계기", b: "b", c: "c" }]).a[0].count === 2, "G9: 같은 A 문장 2건 묶음");
    ok(!(await G.savePlan(L8, { ...planBase, goals: pctGoals(30, 50, 70) }, at(22))).ok, "4단계는 패턴 확정 전 잠김");
    ok((await G.confirmPattern(L8, { a: "a", b: "b", c: "c", chain: ["하나", "둘", "셋"], breakAt: 0, breakAction: "x" }, at(22))).ok, "패턴 확정(사슬 3고리)");
    ok(!(await G.savePlan(L8, { ...planBase, rewardMenu: [], goals: pctGoals(30, 50, 70) }, at(22))).ok && !(await G.savePlan(L8, { ...planBase, incompatible: false, goals: pctGoals(30, 50, 70) }, at(22))).ok, "G10: 보상 메뉴 없거나 양립 불가 체크 없으면 저장 안 됨");
    v = (await view(L8, 22))!;
    ok(v.steps!.steps[4] === "locked", "G10: 5단계 잠김 유지");
    ok(!(await G.startRun(L8, undefined, true, at(22))).ok, "계획을 마치기 전에는 시작 불가");

    /* G31, G12 */
    ok((await G.savePlan(L8, { ...planBase, goals: pctGoals(10, 50, 50) }, at(22))).ok, "G31: 수준 1 10%, 수준 3 50%로 고쳐도 저장(하한 없음)");
    ok(!(await G.startRun(L8, undefined, false, at(22))).ok, "G12: 체크 없이 이대로 시작하기 불가");
    ok((await G.startRun(L8, undefined, true, at(22))).ok, "G12: 이대로 시작하기");
    ok(!(await G.startRun(L8, undefined, true, at(22))).ok, "이대로 시작하기는 한 번만");
    let h8 = await db.habit.findFirstOrThrow({ where: { leaderId: L8.id, active: true } });
    ok(h8.contract.includes("가상리더팔") && h8.contract.includes("2026년 1월 26일부터") && h8.contract.includes("기준을 채우면") && h8.contract.includes("주간 목표를 채운 주에") && h8.contract.includes("1 10% · 2 50% · 3 50%") && !h8.contract.includes("서명"), "G12·G31: 계약서에 이름·시작일·기준을 채우면·주간 목표를 채운 주에·수준별 목표 10%/50%, '서명' 없음");
    v = (await view(L8, 22))!;
    ok(v.steps!.steps.slice(0, 5).every((x) => x === "done") && v.steps!.now === 6 && v.steps!.steps[6] === "open" && v.steps!.steps[7] === "locked", "G12: 시작 뒤 1~5 ✓, 6 지금, 7 열림, 8 잠김");
    ok((await G.editGoals(L8, undefined, [{ kind: "count", value: 2 }, { kind: "pct", value: 50 }, { kind: "pct", value: 50 }], at(23))).ok, "G31: 실행 중 목표 고치기(수준 1 → 한 주에 했어요 2번)");
    h8 = await db.habit.findFirstOrThrow({ where: { leaderId: L8.id, active: true } });
    v = (await view(L8, 23))!;
    ok((h8.contractChanges as { line: string }[]).some((x) => x.line.startsWith("2026-01-27 변경:")) && v.events.some((e) => e.label === "목표 고침"), "G31: 계약서 아래 '{오늘} 변경:' 줄, 계획 수정 기록 '목표 고침'");
    ok((await G.savePlan(L8, { ...planBase, cues: ["면담 메모 맨 위에 물음표", "책상에 메모"], goals: [{ kind: "count", value: 2 }, { kind: "pct", value: 50 }, { kind: "pct", value: 50 }] }, at(23))).ok, "G12: 시작 뒤 4단계 단서 고치기");
    h8 = await db.habit.findFirstOrThrow({ where: { leaderId: L8.id, active: true } });
    ok((h8.contractChanges as { line: string }[]).some((x) => x.line.includes("변경: 계기·결과") && x.line.includes("책상에 메모")) && h8.state === "RUN" && h8.runDay === 22, "G12: 변경 줄 덧붙음, 다시 서명·다시 시작 없이 실행 계속");
    ok(!(await G.editGoals(L8, undefined, [{ kind: "count", value: 9 }, { kind: "pct", value: 50 }, { kind: "pct", value: 50 }], at(23))).ok, "일 기록 계획의 횟수 목표는 7번까지");

    /* G13, G14, G18 */
    rr = await G.record(L8, { op: "done", note: "메모 남김" }, at(23));
    ok(rr.ok && rr.kind === "RUN" && rr.points === 1 && rr.gained === 1, "G13: 실행 중 했어요 → +1점 · 지금 1점");
    rr = await G.record(L8, { op: "miss" }, at(23));
    ok(rr.ok && rr.points === 0, "G13: 같은 날 못 했어요로 바꾸면 0점");
    const log23 = await db.habitLog.findFirstOrThrow({ where: { habitId: h8.id, day: 2 + 21 } });
    ok(log23.note === "메모 남김" && log23.miss === 1 && log23.level === 1, "G14·G18: 메모 없이 기록하면 메모는 그대로, 기록은 못 했어요, 그날 수준 함께 저장");
    ok((await G.record(L8, { op: "done", which: "yesterday" }, at(24))).ok && (await db.habitLog.findFirstOrThrow({ where: { habitId: h8.id, day: 23 } })).done === 1, "G18: 어제 기록 가능(그제 이전은 canRecordDay가 막음)");

    /* G29, G30 */
    const L29 = await mkLeader(A.id, "가상리더횟수");
    await running(L29, { mode: "count" });
    await G.record(L29, { op: "done" }, at(9)); await G.record(L29, { op: "done" }, at(9));
    rr = await G.record(L29, { op: "miss" }, at(9));
    ok(rr.ok && rr.done === 2 && rr.miss === 1 && rr.points === 2, "G29: 했어요 +1 두 번, 못 했어요 +1 한 번 → 2·1, 2점");
    ok(!(await G.record(L29, { op: "none" }, at(9))).ok, "G29: 횟수가 있는 날 '오늘은 상황 없었어요' 꺼짐");
    rr = await G.record(L29, { op: "done-1" }, at(9));
    ok(rr.ok && rr.points === 1, "G29: 했어요 −1 → 1점");
    const h29 = await db.habit.findFirstOrThrow({ where: { leaderId: L29.id, active: true } });
    await putLogs(h29.id, wk(3, [[2, 1], [1, 2], [3, 0]]));
    v = (await view(L29, 22))!;
    ok(v.weeks.find((w) => w.week === 3)?.rate === 67, "G30: 횟수 기록 한 주 월 2·1, 화 1·2, 수 3·0 → 다음 주 67%");
    await G.editGoal(L29, undefined, { ...goalBase, situation: "주간회의" }, at(22));
    ok((await db.habit.findFirstOrThrow({ where: { id: h29.id } })).mode === "count", "G30: 1단계를 고쳐도 기록 방식은 그대로");

    /* G32 보상 */
    {
      const L = await mkLeader(A.id, "가상리더보상");
      const id = await running(L, { goals: pctGoals(50, 60, 70) });
      await putLogs(id, wk(3, [[1, 0], [1, 0], [1, 0], [0, 1]]));
      v = (await view(L, 22))!;
      ok(v.reward.open && v.points.available === 3, "G32: 지난주 75% ≥ 50% → 보상 받기 켜짐, 3점");
      const cr = await G.claimReward(L, undefined, 0, at(22));
      ok(cr.ok && cr.points === 0, "G32: 커피 1잔(3점) 받음 → 0점");
      ok(!(await G.claimReward(L, undefined, 0, at(23))).ok && !(await view(L, 23))!.reward.open, "G32: 같은 주에 다시 켜지지 않음");
      const L2 = await mkLeader(A.id, "가상리더보상둘");
      const id2 = await running(L2, { goals: pctGoals(50, 60, 70) });
      await putLogs(id2, wk(3, [[1, 0], [0, 1], [0, 1], [0, 1]]));
      v = (await view(L2, 22))!;
      ok(!v.reward.open && v.reward.reason === "NOT_MET", "G32: 지난주 25% → 보상 받기 꺼짐(이번 주 목표를 채우면 다음 주에)");
      const L3 = await mkLeader(A.id, "가상리더보상셋");
      const id3 = await running(L3, { goals: pctGoals(50, 60, 70) });
      await putLogs(id3, wk(3, [[1, 0], [1, 0], [1, 0], [0, 1]]));
      v = (await view(L3, 29))!;
      ok(!v.reward.open && v.points.available === 3 && !(await G.claimReward(L3, undefined, 0, at(29))).ok, "G32: 받지 않고 W+2주차로 → 꺼짐, 점수는 남음");
      const L4 = await mkLeader(A.id, "가상리더보상넷");
      const id4 = await running(L4, { goals: pctGoals(50, 60, 70), menu: [{ points: 5, label: "책 한 권" }] });
      await putLogs(id4, wk(3, [[1, 0], [1, 0], [1, 0], [0, 1]]));
      ok((await view(L4, 22))!.reward.open && !(await G.claimReward(L4, undefined, 0, at(22))).ok, "보상은 쓸 수 있는 점수 이하만 고를 수 있음");
    }

    /* G15 막힘 */
    async function blockedCase(n: string, weeks: Row[], level = 2, visit = 29) {
      const L = await mkLeader(A.id, n);
      const id = await running(L, { goals: pctGoals(60, 60, 70), level });
      await putLogs(id, weeks);
      return { L, id, v: (await view(L, visit))! };
    }
    {
      const w3 = wk(3, [[1, 0], [1, 0], [0, 1], [0, 1], [0, 1]], 2); // 40%, 판정일 5
      const w4 = wk(4, [[1, 0], [1, 0], [0, 1], [0, 1]], 2); // 50%, 판정일 4
      const base = await blockedCase("가상리더막힘", [...w3, ...w4]);
      ok(base.v.cards!.blocked && base.v.cards!.blocked.choices.join() === "LEVEL_DOWN,AC_FIX" && !base.v.cards!.levelUp, "G15: 5주차 첫날 막힘 카드, 버튼 '한 수준 낮추기'·'계기·결과 고치기'만(이대로 계속 없음)");
      ok((await G.record(base.L, { op: "done" }, at(29))).ok, "G15: 카드가 떠 있어도 오늘 기록은 그대로");
      ok((await view(base.L, 29))!.cards!.blocked !== null, "G15(d): 아무것도 저장하지 않으면 카드가 남음");
      ok((await G.lowerLevel(base.L, undefined, at(29))).ok, "G15: 한 수준 낮추기");
      v = (await view(base.L, 29))!;
      ok(v.plan.level === 1 && v.events.some((e) => e.line === "29일째 · 수준 2 → 1 (2주 연속 미달)") && !v.cards!.blocked, "G15: 수준 1, 계획 수정 기록 '수준 2 → 1 (2주 연속 미달)', 카드 사라짐");
      ok((await db.habitLog.findFirstOrThrow({ where: { habitId: base.id, day: 29 } })).level === 1, "그날 중에 수준이 바뀌면 그날 기록도 바뀐 수준");
      const a = await blockedCase("가상리더막힘에이", [...w3, ...wk(4, [[1, 0], [0, 1]], 2), ...wk(5, [[0, 1], [0, 1], [0, 1]], 2)], 2, 36);
      ok(!!a.v.cards!.blocked, "G15(a): 3주차 미달·4주차 보류·5주차 미달 → 6주차 카드");
      const b = await blockedCase("가상리더막힘비", [...w3, ...wk(4, [[1, 0], [1, 0], [1, 0]], 2), ...wk(5, [[0, 1], [0, 1], [0, 1]], 2)], 2, 36);
      ok(!b.v.cards!.blocked, "G15(b): 3주차 미달·4주차 충족·5주차 미달 → 카드 없음");
      const cc = await blockedCase("가상리더막힘씨", [...wk(3, [[1, 0], [1, 0], [0, 1], [0, 1], [0, 1]], 1), ...wk(4, [[1, 0], [1, 0], [0, 1], [0, 1]], 1)], 1);
      ok(cc.v.cards!.blocked?.choices.join() === "TARGET_LOWER,AC_FIX", "G15(c): 수준 1이면 '목표 낮추기'·'계기·결과 고치기'");
      ok(!(await G.lowerLevel(cc.L, undefined, at(29))).ok, "수준 1에서는 한 수준 낮추기 없음");
      await G.editGoals(cc.L, undefined, pctGoals(60, 60, 70), at(29));
      ok(!!(await view(cc.L, 29))!.cards!.blocked, "G15(d): 같은 목표로 저장하면 고른 것으로 보지 않음");
      await G.editGoals(cc.L, undefined, pctGoals(40, 60, 70), at(29));
      v = (await view(cc.L, 29))!;
      ok(!v.cards!.blocked && v.events.some((e) => e.kind === "TARGET_LOWER" && e.line.includes("(2주 연속 미달)")), "막힘 카드: 수준 1 목표를 낮춰 저장하면 고른 것(카드 사라짐)");
      const ac = await blockedCase("가상리더막힘에이씨", [...w3, ...w4]);
      await G.savePlan(ac.L, { ...planBase, selfTalk: "한 번 더 물어보자", goals: pctGoals(60, 60, 70) }, at(29));
      v = (await view(ac.L, 29))!;
      ok(!v.cards!.blocked && v.events.some((e) => e.kind === "AC_FIX" && e.line.includes("계기·결과 고침 (2주 연속 미달)")), "막힘 카드: 계기·결과 묶음을 고쳐 저장하면 고른 것");
      const e = await blockedCase("가상리더막힘이", [...w3, ...wk(5, [[0, 1], [0, 1], [0, 1]], 2)], 2, 32);
      ok(!e.v.cards!.blocked, "G15(e): 실행 기록 못 했어요 3일 연속(같은 주, 주가 안 끝남)만으로는 카드 없음");
    }

    /* G16 올리기 */
    {
      const up = async (n: string, goals: { kind: string; value: number }[], w: [number, number][], level = 1) => {
        const L = await mkLeader(A.id, n);
        const id = await running(L, { goals, level });
        await putLogs(id, wk(3, w, level));
        return { L, v: (await view(L, 22))! };
      };
      const a = await up("가상리더올림", pctGoals(40, 60, 70), [[1, 0], [1, 0], [0, 1], [0, 1]]);
      ok(a.v.cards!.levelUp?.shown === "50%" && !a.v.cards!.blocked, "G16: 수준 1 목표 40%, 지난주 4일 중 2일 50% → 올리기 카드");
      ok((await G.chooseLevelUp(a.L, undefined, true, at(22))).ok && (await view(a.L, 22))!.plan.level === 2 && !(await view(a.L, 23))!.cards!.levelUp, "올리기 → 수준 2, 카드 사라짐");
      const b = await up("가상리더올림비", pctGoals(40, 60, 70), [[1, 0], [1, 0]]);
      ok(!b.v.cards!.levelUp, "G16: 판정일 2일이면 카드 없음");
      const c2 = await up("가상리더올림씨", [{ kind: "count", value: 1 }, { kind: "pct", value: 35 }, { kind: "pct", value: 70 }], [[1, 0]]);
      ok(!!c2.v.cards!.levelUp, "G16: 목표 '한 주에 했어요 1번', 판정일 1일 했어요 1 → 카드");
      ok((await G.chooseLevelUp(c2.L, undefined, false, at(22))).ok && !(await view(c2.L, 22))!.cards!.levelUp && (await view(c2.L, 22))!.plan.level === 1, "이대로 한 주 더 → 수준 그대로, 카드 사라짐");
      const d = await up("가상리더올림디", pctGoals(40, 60, 70), [[1, 0], [1, 0], [1, 0]], 3);
      ok(!d.v.cards!.levelUp, "G16: 수준 3이면 올리기 카드 없음");
    }

    /* G19, G20 */
    const lv3 = (w: number, xs: [number, number][], lv = 3) => wk(w, xs, lv);
    const w5 = lv3(5, [[1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [0, 1], [0, 1]]); // 5·2 = 71%
    const w6 = lv3(6, [[1, 0], [1, 0], [1, 0], [1, 0], [0, 1]]); // 4·1 = 80%
    async function g19(n: string, rows: Row[], visit = 43) {
      const L = await mkLeader(A.id, n);
      const id = await running(L, { goals: pctGoals(30, 50, 70), level: 3 });
      await putLogs(id, rows);
      return { L, id, v: (await view(L, visit))! };
    }
    const m = await g19("가상리더유지", [...w5, ...w6]);
    ok(m.v.cards!.maintenance?.card && m.v.steps!.steps[7] !== "locked" && (await db.habit.findFirstOrThrow({ where: { id: m.id } })).stage8Day === 43, "G19: 43일째 유지 단계 카드, 8단계 열림(열린 날 저장)");
    const g19a = await g19("가상리더유지에이", [...w5, ...lv3(6, [[1, 0], [1, 0], [0, 1]])]);
    const g19b = await g19("가상리더유지비", [...w5, ...lv3(6, [[1, 0], [1, 0]])]);
    const g19c = await g19("가상리더유지씨", [...w5, ...lv3(6, [[1, 0], [1, 0], [1, 0]]), [39, 1, 0, "RUN", 2]]);
    const g19d = await g19("가상리더유지디", [], 85);
    ok([g19a, g19b, g19c, g19d].every((x) => x.v.steps!.steps[7] === "locked" && !x.v.cards!.maintenance), "G19(a~d): 67%·보류·수준 2 기록 하루·85일째만 → 8단계 잠김");
    ok(!(await G.startMaintenance(g19d.L, undefined, at(85))).ok, "조건 없이 유지 단계 시작 불가");
    // 실행 계속 → 카드 닫힘, 8단계에서 언제든 시작
    ok((await G.continueRun(m.L, undefined, at(43))).ok && !(await view(m.L, 44))!.cards!.maintenance!.card, "실행 계속 → 유지 카드 닫힘");
    ok((await G.startMaintenance(m.L, undefined, at(44))).ok, "G20: 유지 단계 시작(8단계 화면에서)");
    v = (await view(m.L, 44))!;
    ok(v.plan.state === "MAINTAIN" && v.maint!.weekNo === 0 && v.steps!.now === 8, "G20: 유지 시작 · 다음 주부터 1주째(유지 0주), 지금 8단계");
    v = (await view(m.L, 50))!;
    ok(v.maint!.weekNo === 1 && !v.cards!.levelUp && !v.cards!.blocked, "G20: 다음 주 첫날 유지 1주째, 올리기·막힘 카드 없음");
    async function maintCase(n: string, js: ("MET" | "MISSED" | "PENDING")[]) {
      const x = await g19(n, [...w5, ...w6]);
      await G.startMaintenance(x.L, undefined, at(43));
      const rows: Row[] = [];
      js.forEach((j, i) => rows.push(...lv3(8 + i, j === "MET" ? [[1, 0], [1, 0], [1, 0]] : j === "MISSED" ? [[0, 1], [0, 1], [1, 0]] : [[1, 0]])));
      await putLogs(x.id, rows);
      return { ...x, v: (await view(x.L, 78))! };
    }
    const mA = await maintCase("가상리더유지끝", ["MET", "MET", "MISSED", "MET"]);
    ok(mA.v.maint!.result!.ended && mA.v.maint!.result!.reached && mA.v.maint!.result!.weeks.length === 4, "G20: 유지 충족·충족·미달·충족 → 목표 도달로 마치기");
    const mB = await maintCase("가상리더유지끝비", ["MET", "MISSED", "MISSED", "MET"]);
    ok(mB.v.maint!.result!.ended && !mB.v.maint!.result!.reached && !(await G.finishPlan(mB.L, undefined, "GOAL", at(78))).ok, "G20: 충족·미달·미달·충족 → 목표 도달 아님(실행으로 돌아가기 / 여기서 마치기)");
    const mC = await maintCase("가상리더유지끝씨", ["MET", "PENDING", "PENDING", "MET"]);
    ok(mC.v.maint!.result!.reached, "G20: 충족·보류·보류·충족 → 목표 도달로 마치기");
    ok(!(await G.returnToRun(mA.L, undefined, at(78))).ok && !(await G.returnToRun(mB.L, undefined, at(70))).ok, "실행으로 돌아가기는 유지 끝·기준 미달일 때만");
    ok((await G.returnToRun(mB.L, undefined, at(78))).ok, "G20: 실행으로 돌아가기");
    v = (await view(mB.L, 78))!;
    ok(v.plan.state === "RUN" && v.plan.level === 3 && !v.cards!.maintenance && v.steps!.steps[7] !== "locked", "G20: 수준 3 실행, 유지 카드 없음(8단계는 한 번 열리면 열린 채)");
    await putLogs(mB.id, [...lv3(12, [[1, 0], [1, 0], [1, 0]]), ...lv3(13, [[1, 0], [1, 0], [1, 0]])]);
    ok(!!(await view(mB.L, 92))!.cards!.maintenance?.card && !(await view(mB.L, 85))!.cards!.maintenance, "G20: 다시 2주 연속 충족 뒤에만 유지 카드");
    // 보상: 유지 2·4주차만
    {
      const x = await maintCase("가상리더유지보상", ["MET", "MET", "MET", "MET"]);
      const r8 = R.rewardWindow(G.toInput(await db.habit.findFirstOrThrow({ where: { id: x.id }, include: { logs: true, targets: { orderBy: { createdAt: "asc" } }, events: true, rewards: true } })), 57);
      const r9 = R.rewardWindow(G.toInput(await db.habit.findFirstOrThrow({ where: { id: x.id }, include: { logs: true, targets: { orderBy: { createdAt: "asc" } }, events: true, rewards: true } })), 64);
      ok(!r8.open && r8.reason === "MAINT_SKIP" && r9.open, "보상: 유지 1주차 충족은 받지 않음, 유지 2주차 충족은 다음 주에 받음");
      ok((await G.finishPlan(x.L, undefined, "GOAL", at(78))).ok, "목표 도달로 마치기");
      ok((await G.claimReward(x.L, x.id, 0, at(79))).ok, "유지 4주차 다음 주는 마친 뒤에도 보상 받기");
    }

    /* G21, G35 */
    ok((await G.finishPlan(mA.L, undefined, "GOAL", at(78))).ok, "G35: 목표 도달로 마치기(78일째)");
    ok(!(await G.activePlan(mA.L, at(78))) && (await G.pastPlans(mA.L, at(78)))[0]?.nextCheck === R.kstDate(R.dayStartMs(T0, 106)), "마친 뒤 행동 고르기로, 지난 계획에 다음 확인일(+28일)");
    ok(!(await G.homeCheck(mA.L, at(105))) && (await G.homeCheck(mA.L, at(106)))?.round === 1, "G35: 마친 날+27일 카드 없음, +28일 '요즘도 이어지고 있나요?' 카드");
    const chk = (await G.homeCheck(mA.L, at(106)))!;
    ok(chk.newB === goalBase.newB, "확인 카드에 새 행동 이름");
    const busyL = await mkLeader(A.id, "가상리더바쁨");
    {
      // 다른 계획 진행 중이면 다시 시작 불가
      const bx = await running(busyL, {});
      const done = await db.habit.create({ data: { orgId: A.id, leaderId: busyL.id, oldB: "o", newB: "다른 행동", metric: "m", startedAt: new Date(T0), state: "DONE", active: false, endKind: "GOAL", endedDay: 50, runDay: 8 } });
      await db.habitCheck.createMany({ data: R.checkDueDays(50).map((dueDay, i) => ({ orgId: A.id, leaderId: busyL.id, habitId: done.id, round: i + 1, dueDay })) });
      const bc = (await G.homeCheck(busyL, at(78)))!;
      const ans = await G.answerCheck(busyL, bc.checkId, "SHAKY", at(78));
      ok(ans.ok && !ans.canRestart && !(await G.restartSame(busyL, bc.checkId, 2, true, at(78))).ok && !!bx, "G35: 다른 계획 진행 중이면 '흔들렸어요' 뒤 다시 시작 없음");
    }
    ok(!(await G.restartSame(mA.L, chk.checkId, 2, true, at(106))).ok, "흔들렸어요를 고르기 전에는 다시 시작 없음");
    const ans = await G.answerCheck(mA.L, chk.checkId, "SHAKY", at(106));
    ok(ans.ok && ans.canRestart, "G35: 흔들렸어요 → 같은 계획 다시 시작 가능");
    const rs = await G.restartSame(mA.L, chk.checkId, 2, true, at(106));
    ok(rs.ok, "G35: 수준 2를 골라 이대로 시작하기");
    {
      const nv = (await G.planView(mA.L, at(106)))!;
      const nh = await db.habit.findFirstOrThrow({ where: { leaderId: mA.L.id, active: true } });
      ok(nv.steps!.now === 6 && nv.steps!.steps.slice(0, 5).every((x) => x === "done") && nv.plan.level === 2 && nv.plan.state === "RUN" && nh.restartOf === mA.id && nv.observation?.end === 0, "G35: 6단계 지금, 1~5 ✓, 수준 2, 관찰 없음, 원래 계획 id");
      ok(nh.contract.includes("기준을 채우면") && nh.patternA === "보고가 길어질 때" && (nh.rewardMenu as unknown[]).length === 1 && (await db.habitTarget.count({ where: { habitId: nh.id } })) === 3, "G35: 1·3·4단계·수준별 목표·계약서 복사");
      ok(((await G.record(mA.L, { op: "done" }, at(106))) as { kind?: string }).kind === "RUN", "다시 시작한 계획은 첫날부터 실행 기록");
    }
    {
      const L = await mkLeader(A.id, "가상리더멈춤");
      await running(L, {});
      ok(!(await G.finishPlan(L, undefined, "GOAL", at(20))).ok, "목표 도달로 마치기는 유지 기준을 채웠을 때만");
      ok((await G.finishPlan(L, undefined, "STOP", at(20))).ok && !(await G.activePlan(L, at(20))) && (await G.pastPlans(L, at(20)))[0]?.endKind === "STOP", "G21: 여기서 마치기 → 행동 고르기로, 지난 계획 목록");
      ok(!(await G.homeCheck(L, at(48))), "G35: 여기서 마치기로 마친 계획은 +28일에도 카드 없음");
      const L2 = await mkLeader(A.id, "가상리더오래");
      await running(L2, {});
      v = (await view(L2, 95))!;
      ok(v.plan.state === "RUN" && v.today === 95, "G21: 95일째 실행 중 계획은 자동으로 끝나지 않음(95일째)");
      const L3 = await mkLeader(A.id, "가상리더시작전");
      await G.confirmGoal(L3, { ...goalBase, mode: "day" }, at(1));
      ok(!(await G.finishPlan(L3, undefined, "STOP", at(3))).ok && (await G.changePlan(L3, undefined, at(3))).ok, "시작 전에는 다른 행동으로 바꾸기만");
    }
    {
      // 확인 회차: 앞 회차를 답하지 않으면 다음 확인일에 새 회차만, +112일에는 없음
      const L = await mkLeader(A.id, "가상리더확인");
      const d = await db.habit.create({ data: { orgId: A.id, leaderId: L.id, oldB: "o", newB: "확인 행동", metric: "m", startedAt: new Date(T0), state: "DONE", active: false, endKind: "GOAL", endedDay: 50, runDay: 8 } });
      await db.habitCheck.createMany({ data: R.checkDueDays(50).map((dueDay, i) => ({ orgId: A.id, leaderId: L.id, habitId: d.id, round: i + 1, dueDay })) });
      ok((await G.homeCheck(L, at(106)))?.round === 2 && (await G.homeCheck(L, at(134)))?.round === 3 && !(await G.homeCheck(L, at(162))), "G35: +56일 2회차, +84일 3회차, +112일 카드 없음");
    }

    /* G36 보상 종류(선물·즐기는 일)와 스스로 칭찬 한 줄 */
    {
      const praise = "말을 아꼈다. 잘했어.";
      const menu = [{ points: 3, label: "좋아하는 원두 한 봉", kind: "GIFT" }, { points: 5, label: "보고 싶던 드라마 몰아 보기", kind: "ENJOY" }, { points: 2, label: "맛집 점심", kind: "" }];
      const plan = (o: Partial<G.PlanStepInput>) => ({ ...planBase, goals: pctGoals(30, 50, 70), ...o });
      const L = await mkLeader(A.id, "가상리더칭찬");
      const id = await running(L);
      let h = await db.habit.findUniqueOrThrow({ where: { id } });
      const m0 = h.rewardMenu as { points: number; label: string; kind?: string }[];
      ok(m0.length === 1 && m0[0].label === "커피 1잔" && m0[0].points === 3 && !("kind" in m0[0]) && h.selfPraise === "", "G36: 종류 없는 예전 보상 줄도 저장되고 칭찬은 비어 있음");
      const bad = await G.savePlan(L, plan({ rewardMenu: [{ points: 3, label: "일찍 퇴근", kind: "WORK" }] }), at(9));
      ok(!bad.ok && bad.field === "rewardMenu", "G36: 알 수 없는 보상 종류는 저장 안 됨(rewardMenu 칸 안내)");
      const long = await G.savePlan(L, plan({ rewardMenu: menu, selfPraise: "가".repeat(41) }), at(9));
      ok(!long.ok && long.field === "selfPraise", "G36: 칭찬 41자는 저장 안 됨(selfPraise 칸 안내)");
      ok((await G.savePlan(L, plan({ rewardMenu: menu, selfPraise: `  ${praise}  ` }), at(9))).ok, "G36: 보상 종류·칭찬 한 줄 저장");
      h = await db.habit.findUniqueOrThrow({ where: { id } });
      const m = h.rewardMenu as { kind?: string }[];
      ok(h.selfPraise === praise && m[0].kind === "GIFT" && m[1].kind === "ENJOY" && !("kind" in m[2]), "G36: 선물·즐기는 일 종류가 남고, 고르지 않은 줄은 종류 없음");
      const v36 = (await view(L, 9))!;
      ok(v36.plan.selfPraise === praise && v36.plan.rewardMenu[1].kind === "ENJOY", "G36: 리더 화면 묶음에 칭찬·보상 종류가 있음(4단계 다시 열기)");
      const d1 = await G.record(L, { op: "done" }, at(9));
      ok(d1.ok && d1.gained === 1 && d1.praise === praise, "G36: 실행 중 했어요 → 응답에 칭찬 한 줄(토스트)");
      const m1 = await G.record(L, { op: "miss" }, at(9));
      ok(m1.ok && m1.praise === null, "G36: 못 했어요에는 칭찬 없음");
      await G.savePlan(L, plan({ rewardMenu: menu, selfPraise: "" }), at(10));
      const d2 = await G.record(L, { op: "done" }, at(10));
      ok(d2.ok && d2.praise === null, "G36: 칭찬이 비면 null(화면은 기본 문구 '기록했어요')");
      const Lc = await mkLeader(A.id, "가상리더칭찬횟수");
      await running(Lc, { mode: "count" });
      await G.savePlan(Lc, plan({ rewardMenu: menu, selfPraise: praise }), at(9));
      const c1 = await G.record(Lc, { op: "done" }, at(9)), c2 = await G.record(Lc, { op: "done" }, at(9)), c3 = await G.record(Lc, { op: "done-1" }, at(9));
      ok(c1.ok && c2.ok && c3.ok && c1.praise === praise && c2.praise === praise && c3.praise === null, "G36: 횟수 기록은 +1마다 칭찬, −1에는 없음");
      const Lo = await mkLeader(A.id, "가상리더칭찬관찰");
      const o = await G.confirmGoal(Lo, { ...goalBase, mode: "day" }, at(1));
      if (o.ok) await db.habit.update({ where: { id: o.id }, data: { selfPraise: praise } });
      const ob = await G.record(Lo, { op: "done" }, at(1));
      ok(ob.ok && ob.kind === "OBS" && ob.praise === null, "G36: 관찰 중 기록에는 칭찬 없음");
      const hrOut = JSON.stringify([await orgReport(A.id, at(10)), await orgPulsePrePost(A.id, 3, at(10))]);
      ok(!hrOut.includes(praise) && !/GIFT|ENJOY|원두|드라마|selfPraise|rewardMenu/.test(hrOut), "G36: HR 리포트·팀 펄스 응답에 칭찬 문구·보상 종류·보상 이름 없음");
    }

    /* G22, G22b, G23 HR 리포트 */
    {
      const C = await mkOrg("C");
      const now = at(8);
      for (let i = 0; i < 3; i++) {
        const L = await mkLeader(C.id, `리포트리더${i}`);
        const h = await db.habit.create({ data: { orgId: C.id, leaderId: L.id, oldB: "o", newB: `과제${i}`, metric: "m", startedAt: new Date(T0), state: "RUN", runDay: 1, levels: [{ day: 1, level: 1 }] } });
        await putLogs(h.id, [[1, 1, 0], [2, 1, 0], [3, 0, 1], [4, 0, 1, "OBS"], [5, 0, 1, "OBS"], [6, 0, 1, "OBS"]]);
      }
      const rep = await orgReport(C.id, now);
      const wk1 = rep.weeks.find((w) => w.s + w.f > 0)!;
      ok(wk1.rate === 67 && wk1.s === 6 && wk1.f === 3, "G22: 실행 6·3 + 관찰 0·9 → 그 주 성공률 67%(관찰 제외)");
      ok(rep.recording === 3 && rep.rows.every((r) => Object.keys(r).sort().join() === "days,habit,id,name"), "G23: 리더별 표는 과제 이름과 기록 여부만(단계·수준·포인트·지지자 없음)");
      const D = await mkOrg("D");
      const Lc = await mkLeader(D.id, "횟수리더");
      const hc = await db.habit.create({ data: { orgId: D.id, leaderId: Lc.id, oldB: "o", newB: "x", metric: "m", mode: "count", startedAt: new Date(T0), state: "RUN", runDay: 1 } });
      await putLogs(hc.id, [[1, 6, 2]]);
      for (let i = 0; i < 2; i++) {
        const L = await mkLeader(D.id, `일리더${i}`);
        const h = await db.habit.create({ data: { orgId: D.id, leaderId: L.id, oldB: "o", newB: "x", metric: "m", startedAt: new Date(T0), state: "RUN", runDay: 1 } });
        await putLogs(h.id, [[1, 1, 0], [2, 1, 0], [3, 0, 1], [4, 0, 1]]);
      }
      ok((await orgReport(D.id, now)).weeks.find((w) => w.s + w.f > 0)?.rate === 63, "G22b: 횟수 기록 6·2 + 일 기록 2·2 ×2 → 10 ÷ 16 = 63%");
      // 이전 방식 기록은 실행 기록처럼(기획서 7장)
      const E = await mkOrg("E");
      for (let i = 0; i < 3; i++) {
        const L = await mkLeader(E.id, `이전리더${i}`);
        const h = await db.habit.create({ data: { orgId: E.id, leaderId: L.id, oldB: "o", newB: "x", metric: "m", startedAt: new Date(T0), state: "LEGACY" } });
        await putLogs(h.id, [[1, 1, 0, "LEGACY"], [2, 0, 1, "LEGACY"]]);
      }
      ok((await orgReport(E.id, now)).weeks.find((w) => w.s + w.f > 0)?.rate === 50, "G25: 이전 방식 기록은 실행 기록처럼 리포트에 들어감");
    }

    /* G24 회사·리더 분리 */
    {
      const LA = await mkLeader(A.id, "분리리더A");
      const idA = await running(LA, {});
      const LB = await mkLeader(B.id, "다른회사리더");
      const LC = await mkLeader(A.id, "같은회사다른리더");
      const before = JSON.stringify(await db.habit.findFirstOrThrow({ where: { id: idA }, include: { logs: true, targets: true } }));
      for (const X of [LB, LC]) {
        ok(!(await G.record(X, { habitId: idA, op: "done" }, at(9))).ok, `G24: ${X.name}가 A 계획 id로 기록 요청 → 거부`);
        ok(!(await G.addAbc(X, { habitId: idA, when: "am", a: "a", b: "b", c: "c" }, at(9))).ok, `G24: ${X.name} ABC 저장 거부`);
        ok(!(await G.savePlan(X, { habitId: idA, ...planBase, goals: pctGoals(5, 5, 5) }, at(9))).ok && !(await G.editGoals(X, idA, pctGoals(5, 5, 5), at(9))).ok, `G24: ${X.name} 계획·목표 저장 거부`);
        ok(!(await G.finishPlan(X, idA, "STOP", at(9))).ok && !(await G.claimReward(X, idA, 0, at(9))).ok && !(await S.saveSupporter(X, idA, { name: "남" })).ok, `G24: ${X.name} 마치기·보상·지지자 거부`);
      }
      ok(before === JSON.stringify(await db.habit.findFirstOrThrow({ where: { id: idA }, include: { logs: true, targets: true } })), "G24: A의 데이터가 바뀌지 않음");
      ok((await db.habitAbc.count({ where: { habitId: idA } })) === 0, "G24: A 계획에 다른 사람 ABC 없음");
    }

    /* G33 지지자 */
    {
      const L = await mkLeader(A.id, "지지리더");
      const id = await running(L, { goals: pctGoals(50, 60, 70) });
      ok(!(await S.saveSupporter(L, undefined, { name: "인사담당", email: hrA.email.toUpperCase() })).ok, "G33: 같은 회사 HR 계정 이메일은 저장 안 됨(HR 담당자는 지지자로 정할 수 없어요)");
      const sv = await S.saveSupporter(L, undefined, { name: "김지원", role: "동료", email: `friend-${tag}@example.com` });
      ok(sv.ok && sv.warnCompanyDomain === true, "지지자 저장, 회사와 같은 도메인이면 경고");
      ok(!(await S.setSupporterMail(L, undefined, { on: true, informed: true, agree: false })).ok, "G33: 동의 확인 없이는 켜지지 않음");
      ok((await S.setSupporterMail(L, undefined, { on: true, informed: true, agree: true }, at(9))).ok && (await S.supporterView(L))?.status === "WAITING", "G33: 확인하면 켜짐(받는 분 확인 기다림)");
      const sup = await db.supporter.findFirstOrThrow({ where: { habitId: id } });
      ok(sup.acceptTokenHash === null && (await db.supporterMailLog.count({ where: { habitId: id, kind: "INVITE", status: "HELD" } })) === 1 && !S.SUPPORTER_SENDING, "발송 꺼짐: 초대는 기록만(HELD), 토큰도 아직 없음");
      const tk = (await S.issueInvite(sup.id, at(9)))!;
      const s2 = await db.supporter.findFirstOrThrow({ where: { id: sup.id } });
      ok(tk.accept.length >= 22 && s2.acceptTokenHash === crypto.createHash("sha256").update(tk.accept).digest("hex") && !JSON.stringify(s2).includes(tk.accept) && !JSON.stringify(s2).includes(tk.unsub), "토큰 128비트 이상, DB에는 SHA-256 해시만");
      ok((await S.acceptSupporter(tk.accept, { age14: false, agree: true }, at(9))).state === "need", "받기: 14세 확인 없으면 안 됨");
      ok((await S.acceptSupporter(tk.accept, { age14: true, agree: true }, at(9))).ok && (await S.supporterView(L))?.status === "SENDING", "받기 → 보내는 중");
      // 3주차(15~21일째) 75%
      await putLogs(id, wk(3, [[1, 0], [1, 0], [1, 0], [0, 1]]));
      const before = await S.queueSupporterMails(at(23, 8));
      ok(!before.some((x) => x.habitId === id), "7W+2일째 09:00 전에는 없음");
      const q1 = (await S.queueSupporterMails(at(23, 10))).filter((x) => x.habitId === id);
      ok(q1.length === 1 && q1[0].week === 3 && q1[0].text.includes("지지리더") && q1[0].text.includes("75%"), "G33: (7W+2)일째 09시 작업 → 지지자 메일 기록 1건, 본문에 리더 이름과 75%");
      ok(![goalBase.newB, goalBase.situation, "점", "수준", "목표", "충족", A.name].some((w) => q1[0].text.includes(w) || q1[0].subject.includes(w)), "G33: 본문에 과제 이름·상황·포인트·수준·목표·충족·회사 이름 없음");
      ok((await S.queueSupporterMails(at(23, 11))).filter((x) => x.habitId === id).length === 0 && (await db.supporterMailLog.count({ where: { habitId: id, kind: "WEEKLY" } })) === 1, "G33: 같은 날 다시 돌려도 1건");
      const log = await db.supporterMailLog.findFirstOrThrow({ where: { habitId: id, kind: "WEEKLY" } });
      ok(log.status === "HELD" && !("body" in log) && !JSON.stringify(log).includes("75"), "메일 기록에는 본문·주소·성공률 없음, 발송 꺼짐(HELD)");
      ok((await db.outboxMail.count({ where: { orgId: A.id } })) === 0, "지지자 메일은 HR 발송함(OutboxMail)에 남지 않음");
      // 관찰 중에는 없음
      const Lo = await mkLeader(A.id, "지지관찰");
      const po = await G.confirmGoal(Lo, { ...goalBase, mode: "day" }, at(1));
      if (po.ok) {
        await db.supporter.create({ data: { orgId: A.id, leaderId: Lo.id, habitId: po.id, name: "누군가", email: `o-${tag}@example.com`, mailOn: true, status: "ACTIVE", acceptedAt: new Date(at(1)) } });
        ok(!(await S.queueSupporterMails(at(16, 10))).some((x) => x.habitId === po.id), "G33: 관찰 중에는 생기지 않음");
      }
      // 끄면 다음 주에 없음
      ok((await S.setSupporterMail(L, undefined, { on: false }, at(24))).ok, "메일 끄기");
      await putLogs(id, wk(4, [[1, 0], [1, 0], [1, 0]]));
      ok(!(await S.queueSupporterMails(at(30, 10))).some((x) => x.habitId === id), "G33: 메일을 끄면 다음 주에 생기지 않음");
      const s3 = await db.supporter.findFirstOrThrow({ where: { id: sup.id } });
      ok(s3.email === null && s3.name === "김지원" && (await S.supporterView(L))?.status === "OFF" && (await db.supporterMailLog.count({ where: { habitId: id, kind: "END" } })) === 1, "리더가 끄면 이메일 삭제(이름은 리더 메모로), 끝 알림 기록 1건");
      // 그만 받기 → 차단
      await S.saveSupporter(L, undefined, { name: "박지지", email: `p-${tag}@example.com` });
      await S.setSupporterMail(L, undefined, { on: true, informed: true, agree: true }, at(30));
      const t2 = (await S.issueInvite(sup.id, at(30)))!;
      await S.unsubscribeSupporter(t2.unsub, at(31));
      const s4 = await db.supporter.findFirstOrThrow({ where: { id: sup.id } });
      ok(s4.status === "ENDED" && s4.email === null && s4.name === null && (await S.supporterView(L))?.status === "OFF", "그만 받기 → 즉시 멈추고 이메일·이름 삭제, 리더 화면 '보내지 않음'(거절 구분 없음)");
      ok(!(await S.saveSupporter(L, undefined, { name: "박지지", email: `P-${tag}@example.com` })).ok, "그만 받은 주소는 다시 넣을 수 없음(HMAC)");
      ok((await S.unsubscribeSupporter(t2.unsub, at(32))).ok && (await S.unsubscribeSupporter("없는토큰", at(32))).ok, "지운 뒤·없는 토큰도 같은 결과");
      // 초대 14일 만료
      const Le = await mkLeader(A.id, "지지만료");
      const ie = await running(Le, {});
      await S.saveSupporter(Le, undefined, { name: "기다림", email: `w-${tag}@example.com` });
      await S.setSupporterMail(Le, undefined, { on: true, informed: true, agree: true }, at(9));
      const se = await db.supporter.findFirstOrThrow({ where: { habitId: ie } });
      const te = (await S.issueInvite(se.id, at(9)))!;
      ok((await S.acceptSupporter(te.accept, { age14: true, agree: true }, at(24))).state === "gone" && (await db.supporter.findFirstOrThrow({ where: { id: se.id } })).email === null, "받기 링크 14일 지나면 정보 삭제");
      // 계획 끝나면 멈춤
      await G.finishPlan(L, undefined, "STOP", at(33));
      ok((await db.supporter.findFirstOrThrow({ where: { id: sup.id } })).mailOn === false, "계획을 마치면 지지자 메일 멈춤");
    }

    /* G34 DB: 알림 목록 */
    {
      const L = await mkLeader(A.id, "알림리더");
      const id = await running(L, {});
      await db.habit.update({ where: { id }, data: { cueTimes: [{ dow: R.kstDow(at(15)), time: "10:00" }] } });
      const d15 = R.dayStartMs(T0, 15);
      await G.queueReminders(d15, at(15, 0), A.id);
      await G.queueReminders(d15, at(15, 0), A.id);
      const items = await db.reminderItem.findMany({ where: { leaderId: L.id } });
      ok(items.length === 2 && items.every((x) => x.status === "HELD") && items.some((x) => x.kind === "CUE" && x.at.getTime() === d15 + (9 * 60 + 50) * 6e4), "G34 DB: 상황 직전 09:50 + 하루 끝 18:00, 두 번 돌려도 같은 수(보내지 않고 HELD)");
      await G.record(L, { op: "done" }, at(15));
      ok((await db.reminderItem.findFirstOrThrow({ where: { leaderId: L.id, kind: "DAY_END" } })).status === "CANCELED", "G34: 그날 기록하면 하루 끝 알림 취소");
      ok(!(await G.saveReminders(L, { cueOn: true, dayEndOn: true, dayEndTime: "25:00" })).ok && (await G.saveReminders(L, { cueOn: false, dayEndOn: true, dayEndTime: "21:30" })).ok, "하루 끝 시각은 리더가 고름(잘못된 시각 거부)");
    }

    /* G25 이전 방식 */
    {
      const L = await mkLeader(A.id, "이전리더");
      const h = await db.habit.create({ data: { orgId: A.id, leaderId: L.id, oldB: "o", newB: "이전 행동", metric: "m", startedAt: new Date(at(1)), state: "LEGACY" } });
      v = (await view(L, 3))!;
      ok(v.legacy && v.steps === null && v.cards === null, "G25: 이전 방식 계획은 8단계 표시·카드 없음");
      rr = await G.record(L, { op: "done" }, at(3));
      ok(rr.ok && rr.kind === "LEGACY" && rr.day === 3, "G25: 홈 기록 버튼은 이전 방식 기록으로 저장");
      const ch = await G.changePlan(L, undefined, at(3));
      ok(ch.ok && ch.prefill?.newB === "이전 행동" && (await db.habit.findFirstOrThrow({ where: { id: h.id } })).state === "CHANGED" && (await db.habitLog.count({ where: { habitId: h.id } })) === 1, "G25: 같은 행동으로 8단계 시작 → 이전 계획 바꿈(기록 보존), 1단계 채울 문장");
    }

    /* G40 행동 제안(AI 제안, 고정 은행 없음). AI는 부르지 않는다: 키 없는 동작, 캐시, 근거 서버 확인, 회사 분리. */
    {
      const okItem = { oldB: "회의에서 결론을 먼저 말한다", newB: "주간 회의 안건마다 팀원 의견을 먼저 묻기", metric: "안건마다 내 의견보다 질문을 먼저 했는지" };
      ok(SG.suggestionProblems(okItem).length === 0, "G40 순수: 관찰 가능한 행동(동사로 끝남, 80자 이내)은 통과");
      ok(SG.suggestionProblems({ ...okItem, newB: "경청하는 태도 갖기" }).includes("새 행동이 보이지 않는 마음·태도"), "G40 순수: 태도·마음은 거름");
      ok(SG.suggestionProblems({ ...okItem, newB: "추가 진단을 받아 보기" }).includes("진단·점수 언급"), "G40 순수: 추가 진단 권유는 거름");
      ok(SG.suggestionProblems({ ...okItem, metric: "인사 평가에 반영했는지" }).includes("평가·인사 낱말"), "G40 순수: 평가 낱말은 거름");
      ok(SG.suggestionProblems({ ...okItem, oldB: "ENTJ라서 밀어붙인다" }).includes("성격·유형 이름"), "G40 순수: 성격 유형 이름은 거름");
      ok(SG.suggestionProblems({ ...okItem, newB: "가".repeat(81) + "기" }).includes("새 행동 80자 초과"), "G40 순수: 새 행동 80자 초과는 거름");

      const L = await mkLeader(A.id, "제안리더"), LB = await mkLeader(B.id, "제안리더B"), L0 = await mkLeader(A.id, "진단없는리더");
      const savedKey = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
      try {
        ok((await SG.suggestBehaviors(L0)).status === "no_diag", "G40: 확인된 진단이 없으면 no_diag(고정 후보 없음)");
        const dv = await db.diagnostic.create({ data: { orgId: A.id, leaderId: L.id, name: "가상 사내 360 진단", kind: "FILE", strengths: ["목표 공유"], devAreas: ["회의에서 결론을 먼저 말해 의견이 덜 나옴", "업무를 직접 처리해 맡기는 폭이 좁음"], risks: [], status: "REVIEW", legacy: true } });
        ok((await SG.suggestBehaviors(L)).status === "no_diag", "G40: HR 확인 전 진단은 쓰지 않음");
        await db.diagnostic.update({ where: { id: dv.id }, data: { status: "CONFIRMED", confirmedAt: new Date(at(1)) } });
        ok((await SG.suggestBehaviors(L)).status === "ai_off", "G40: 키가 없으면 ai_off(오류 없이)");
        const ds = await leaderDiagnostics(A.id, L.id);
        const ev = SG.suggestEvidence(ds);
        ok(ev.length === 2 && ev.every((e) => e.diag === "가상 사내 360 진단" && e.category === "개발 영역") && !ev.some((e) => e.label === "목표 공유"), "G40: 근거는 개발 영역만(강점 제외), 진단 이름 그대로");
        const p = SG.parseSuggestions(JSON.stringify({ items: [{ ref: 1, ...okItem }, { ref: 9, ...okItem, newB: "다른 행동 하기" }, { ref: 2, ...okItem, newB: "MBTI 검사 받아 보기" }, { ref: 2, oldB: "중요한 일은 직접 한다", newB: "이번 주 일 하나를 팀원에게 맡기고 마감만 정하기", metric: "맡긴 일에 중간에 손대지 않았는지" }] }), ev);
        ok(p.items.length === 2 && p.dropped.length === 2 && p.items[0].basis === "가상 사내 360 진단 · 개발 영역 '회의에서 결론을 먼저 말해 의견이 덜 나옴'", "G40: 없는 근거 번호·규칙 위반은 버리고, 근거 줄은 서버가 입력 목록에서 조립");
        const key = SG.suggestKey(ds, "");
        const items = p.items.map((x, i) => ({ id: `s-${String(i).repeat(12)}`, ...x }));
        await db.growSuggestion.create({ data: { orgId: A.id, leaderId: L.id, key, items } });
        const c1 = await SG.suggestBehaviors(L);
        ok(c1.status === "ok" && c1.fromCache && c1.items.length === 2 && c1.basedOn[0] === "가상 사내 360 진단", "G40: 같은 진단이면 캐시를 씀(AI 다시 안 부름)");
        ok((await SG.getSuggestion(L, items[0].id))?.newB === okItem.newB && (await SG.getSuggestion(LB, items[0].id)) === null && (await SG.getSuggestion({ id: L.id, orgId: B.id }, items[0].id)) === null, "G40: 제안 한 개 조회는 본인·회사 것만");
        await db.diagnostic.update({ where: { id: dv.id }, data: { confirmedAt: new Date(at(2)) } });
        ok((await SG.suggestBehaviors(L)).status === "ai_off", "G40: 진단이 바뀌면 캐시를 쓰지 않고 다시 만들려 함(키 없으면 ai_off)");
        const g = await G.confirmGoal(L, { ...goalBase, mode: "day", origin: items[1].id, basis: "조작한 근거" }, at(1));
        const h = g.ok ? await db.habit.findFirstOrThrow({ where: { id: g.id } }) : null;
        ok(h?.origin === items[1].id && h?.basis === items[1].basis, "G40: 제안에서 시작하면 근거는 서버 캐시 값(보낸 근거 무시)");
        const g2 = await G.confirmGoal(L0, { ...goalBase, mode: "day", origin: "grow-0", basis: "옛 은행 근거" }, at(1));
        const h2 = g2.ok ? await db.habit.findFirstOrThrow({ where: { id: g2.id } }) : null;
        ok(h2?.origin === "custom" && h2?.basis === "", "G40: 제안 id가 아닌 출처(옛 은행 id 등)는 직접 쓰기로 저장, 근거 비움");
      } finally {
        if (savedKey) process.env.ANTHROPIC_API_KEY = savedKey;
      }
    }

    /* G26 문구 */
    {
      const texts = [
        ...(await db.habit.findMany({ where: { orgId: A.id }, select: { contract: true, contractChanges: true } })).map((h) => h.contract + JSON.stringify(h.contractChanges)),
        ...(await db.habitEvent.findMany({ where: { orgId: A.id }, select: { line: true } })).map((e) => e.line),
        ...(await db.reminderItem.findMany({ where: { orgId: A.id }, select: { text: true } })).map((e) => e.text),
        R.supporterWeeklyMail({ supporterName: "a", leaderName: "b", week: 3, rate: null, pending: true }).text,
        fs.readFileSync(path.join(__dirname, "../src/lib/growth.ts"), "utf8").match(/"[^"\n]*"/g)!.join(" "),
      ].join("\n");
      ok(!BANNED.some((w) => texts.includes(w)) && !/실패/.test(texts.replace(/fail/g, "")), "G26: 계약서·수정 기록·알림·메일·안내 문구에 '의지·게으·실패자·노력이 부족·실패' 없음");
    }
  } finally {
    await db.organization.deleteMany({ where: { id: { in: orgs } } });
  }

  /* ───── 3. 코드 확인 ───── */
  const src = (p: string) => fs.readFileSync(path.join(__dirname, "../src", p), "utf8");
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const act = src("app/me/actions.ts");
  const chat = act.slice(act.indexOf("export async function sendChat"), act.indexOf("export async function", act.indexOf("export async function sendChat") + 10));
  ok(!/abc|chain|contract|relapse|pattern|selfTalk|rewardMenu|levels|targets/i.test(chat) && /select: \{ oldB: true, newB: true, logs: \{ select: \{ done: true, miss: true, kind: true \} \} \}/.test(chat), "G27: sendChat은 과제 이름과 기록 수만 읽음(ABC·사슬·계약·재발 대비 X)");
  ok(habitLine({ oldB: "a", newB: "b", logs: [{ done: 1, miss: 0, kind: "RUN" }, { done: 0, miss: 1, kind: "RUN" }, { done: 1, miss: 0, kind: "OBS" }] }) === `지금 행동 과제: "a" → "b", 실행 기록 2일, 했어요 1일`, "G27: 코칭 한 줄은 실행 기록 일수·했어요 일수만(관찰 제외)");
  const hrFiles = [...walk(path.join(__dirname, "../src/app/hr")), path.join(__dirname, "../src/lib/report.ts"), path.join(__dirname, "../src/lib/pulse.ts")];
  const strip = (t: string) => t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  ok(hrFiles.every((f) => !/supporter|Supporter|habitAbc|habitEvent|habitReward|habitTarget|growth"|growth'|lib\/growth|lib\/supporter/.test(strip(fs.readFileSync(f, "utf8")))), "G23·G33: HR 화면·리포트 코드는 지지자·ABC·목표·보상·성장 계획 저장 함수를 읽지 않음");
  ok(hrFiles.every((f) => !/selfPraise|rewardMenu|RewardKind|REWARD_KINDS|"GIFT"|"ENJOY"/.test(strip(fs.readFileSync(f, "utf8")))), "G36: HR 화면·리포트 코드는 칭찬 한 줄·보상 메뉴·보상 종류를 읽지 않음");
  const supSrc = strip(src("lib/supporter.ts"));
  ok(!/queueMail\(|outboxMail|sendDirect\(|fetch\(/.test(supSrc) && !S.SUPPORTER_SENDING, "지지자 메일: 발송함·발송 함수를 쓰지 않음, 발송 스위치 꺼짐");
  ok(!/console\.(log|error|warn)/.test(supSrc) && !/console\.(log|error|warn)/.test(strip(src("lib/growth.ts"))), "지지자·성장 계획 코드는 로그를 남기지 않음(이메일·토큰·성공률)");
  const grow = strip(src("lib/growth.ts")) + strip(src("app/me/grow-actions.ts"));
  ok(!/\$queryRawUnsafe|\$executeRawUnsafe/.test(grow), "원시 SQL 없음");
  ok((strip(src("app/me/grow-actions.ts")).match(/export async function/g) ?? []).length === (strip(src("app/me/grow-actions.ts")).match(/await who\(\)/g) ?? []).length, "모든 성장 계획 서버 액션이 requireConsentedLeader(who)로 시작");

  ok(!fs.existsSync(path.join(__dirname, "../src/lib/habits.ts")) && walk(path.join(__dirname, "../src")).every((f) => !/lib\/habits"|HABITS\b/.test(fs.readFileSync(f, "utf8"))), "G40: 고정 행동 은행(habits.ts, HABITS) 없음");
  ok(/withAi\(\{ orgId: u\.orgId, userId: u\.id, kind: "suggest" \}/.test(src("lib/grow-suggest.ts")) && /suggestGate\(/.test(src("lib/grow-suggest.ts")), "G40: 행동 제안 AI 호출은 사용량 기록·리더 하루 한도로 감쌈");

  /* ───── 4. 기존 데이터 이전(마이그레이션) ───── */
  const noOrg = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "Habit" h JOIN "User" u ON u.id = h."leaderId" WHERE h."orgId" <> u."orgId"`;
  ok(Number(noOrg[0].n) === 0, "G25: 모든 계획의 orgId = 리더 회사");
  const badLegacy = await db.habitLog.count({ where: { kind: "LEGACY", OR: [{ done: { gt: 1 } }, { miss: { gt: 1 } }] } });
  ok(badLegacy === 0, "G25: 이전 방식 기록은 했어요·못 했어요·상황 없음 중 하나(1·0·아니오 / 0·1·아니오 / 0·0·예)");
  ok((await db.habit.count({ where: { state: "LEGACY", active: false } })) === 0 && (await db.habit.count({ where: { state: "CHANGED", active: true } })) === 0, "G25: 진행 중이던 계획 = 이전 방식, 끝난 계획 = 바꿈");

  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
