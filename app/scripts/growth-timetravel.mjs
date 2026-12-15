// 성장 계획 화면 확인용: 가상 회사·리더 만들기, "N일째로 옮기기", 과거 기록 넣기, 정리.
// 앱에는 날짜 조작 기능이 없습니다(기획서 10장). 이 스크립트가 DB의 시작 시각을 앞당겨 같은 효과를 냅니다.
// 모든 이름·메일·행동은 가상입니다(example.com). 운영 DB에는 쓰지 않습니다.
//
// 코드에서: import { connect, createFixture, setToday, putLogs, ... } from "../scripts/growth-timetravel.mjs"
// 명령줄(app/ 에서): node scripts/growth-timetravel.mjs fixture <태그>
//                    node scripts/growth-timetravel.mjs day <계획id> <N일째>
//                    node scripts/growth-timetravel.mjs clean <회사id>
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

export const DAY = 86400000;
export const PASSWORD = "leaderpass1";
export const CONSENT_VERSION = 2; // src/lib/consent.ts 와 같은 값. 올리면 여기도 올립니다.

export function connect() {
  return new PrismaClient();
}

// 회사 하나 + HR 1명 + 리더 n명(동의 끝, 비밀번호 PASSWORD). 이메일은 태그로 구분합니다.
export async function createFixture(db, { tag, leaders = ["김도윤"], orgName } = {}) {
  const t = tag || Date.now().toString(36);
  const org = await db.organization.create({ data: { name: orgName || `가상회사 ${t}` } });
  const hash = await bcrypt.hash(PASSWORD, 4);
  const hr = await db.user.create({ data: { orgId: org.id, email: `hr-${t}@example.com`, name: "이HR", role: "HR", passwordHash: hash, consentAt: new Date(), consentVersion: CONSENT_VERSION } });
  const ls = [];
  for (const [i, name] of leaders.entries()) {
    ls.push(await db.user.create({
      data: { orgId: org.id, email: `leader${i}-${t}@example.com`, name, title: "상무 · 가상본부장", role: "LEADER", passwordHash: hash, consentAt: new Date(), consentVersion: CONSENT_VERSION, jd: "신규 사업 조직 셋업\n구성원 육성" },
    }));
  }
  return { org, hr, leaders: ls, tag: t, password: PASSWORD };
}

// 진단 하나를 HR이 확인한 상태로 넣습니다(G1: 개발 영역 문장으로 후보 순서가 바뀌는지).
export async function addConfirmedDiagnostic(db, { orgId, leaderId, name = "가상 사내 360 진단", devAreas = ["팀원에게 일을 맡기지 않고 직접 처리함"] }) {
  return db.diagnostic.create({
    data: { orgId, leaderId, name, takenOn: "2026-09", kind: "FILE", fileName: "가상.pdf", strengths: ["성과 책임감"], devAreas, risks: [], detail: "가상 진단 요약입니다.", status: "CONFIRMED", confirmedAt: new Date(), legacy: true },
  });
}

export const activePlan = (db, leaderId) => db.habit.findFirst({ where: { leaderId, active: true }, orderBy: { startedAt: "desc" } });
export const lastPlan = (db, leaderId) => db.habit.findFirst({ where: { leaderId }, orderBy: { startedAt: "desc" } });

// 오늘이 이 계획의 N일째가 되도록 시작 시각을 옮깁니다(기록의 day 숫자는 그대로).
export async function setToday(db, habitId, n) {
  const startedAt = new Date(Date.now() - (n - 1) * DAY);
  await db.habit.update({ where: { id: habitId }, data: { startedAt } });
  return startedAt;
}

// 과거 기록 넣기. rows: [{ day, done, miss, none, kind: "OBS"|"RUN", level }]. 같은 날이 있으면 덮어씁니다.
export async function putLogs(db, habitId, rows) {
  for (const r of rows) {
    const data = { done: r.done ?? 0, miss: r.miss ?? 0, none: !!r.none, kind: r.kind ?? "OBS", level: r.level ?? null, note: r.note ?? "" };
    await db.habitLog.upsert({ where: { habitId_day: { habitId, day: r.day } }, update: data, create: { habitId, day: r.day, ...data } });
  }
}

// 일 기록 주 하나: days = ["d","m","d","n",...] (d 했어요, m 못 했어요, n 상황 없었어요, - 기록 없음). week = W주차, 7칸.
export function weekRows(week, days, kind = "RUN", level = 1) {
  return [...days].map((c, i) => ({ c, day: 7 * (week - 1) + i + 1 })).filter((x) => x.c !== "-")
    .map(({ c, day }) => ({ day, done: c === "d" ? 1 : 0, miss: c === "m" ? 1 : 0, none: c === "n", kind, level }));
}

// 실행 중인 계획을 DB로 바로 만듭니다(1~5단계를 화면으로 거치지 않는 시나리오용).
// today = 오늘이 몇 일째인지, runDay = 이대로 시작하기를 누른 날, goals = 수준별 목표 3개.
export async function createRunPlan(db, { orgId, leaderId, mode = "day", today = 1, runDay = 1, goals, level = 1, newB = "회의에서 결론을 말하기 전에 팀원에게 먼저 묻는다", situation = "주간회의", baseline = 20, rewardMenu, selfPraise = "", state = "RUN", maintDay = null }) {
  const gs = goals || [{ kind: "pct", value: 30 }, { kind: "pct", value: 50 }, { kind: "pct", value: 70 }];
  const h = await db.habit.create({
    data: {
      orgId, leaderId, startedAt: new Date(Date.now() - (today - 1) * DAY), state, mode, active: true,
      oldB: "결론부터 말해 버린다", newB, metric: "회의에서 먼저 질문을 한 번 이상 했다", situation,
      obsEndDay: 7, baseline, patternA: "보고가 길어질 때", patternB: "끼어들어 결론을 말한다", patternC: "회의가 빨리 끝난다",
      chain: ["자료를 먼저 본다", "답이 보인다", "끼어든다"], breakAt: 1, breakAction: "질문 한 줄을 먼저 던진다", patternAt: new Date(),
      cues: ["회의 자료 첫 줄에 먼저 묻기 적어 두기"], selfTalk: "내 답은 마지막에.", incompatible: true, level1Sits: ["1:1 면담"], level2Sits: ["주간회의"],
      rewardMenu: rewardMenu || [{ points: 3, label: "커피 1잔", kind: "GIFT" }, { points: 10, label: "보고 싶던 드라마 몰아 보기", kind: "ENJOY" }], selfPraise, planAt: new Date(),
      runDay, levels: [{ day: runDay, level }], contract: "가상 계약서", contractAt: new Date(), maintDay,
    },
  });
  await db.habitTarget.createMany({ data: gs.map((g, i) => ({ orgId, leaderId, habitId: h.id, level: i + 1, kind: g.kind, value: g.value, fromDay: 1, recommended: false, recKind: g.kind, recValue: g.value })) });
  return h;
}

// 목표 도달로 마친 계획(마친 뒤 확인 카드용). 확인일 3개(마친 날 + 28·56·84일)를 만듭니다. today = 오늘이 시작일부터 몇 일째인지.
export async function createDonePlan(db, { orgId, leaderId, endedDay = 50, today, endKind = "GOAL", newB = "회의에서 먼저 묻는다", makeChecks = true }) {
  const h = await db.habit.create({
    data: {
      orgId, leaderId, startedAt: new Date(Date.now() - (today - 1) * DAY), state: "DONE", active: false, endKind, endedDay, endedAt: new Date(Date.now() - (today - endedDay) * DAY), runDay: 8,
      oldB: "결론부터 말해 버린다", newB, metric: "먼저 질문했다", situation: "주간회의", obsEndDay: 7, baseline: 20, levels: [{ day: 8, level: 1 }, { day: 30, level: 3 }],
      rewardMenu: [{ points: 3, label: "커피 1잔" }], planAt: new Date(), patternAt: new Date(), cues: ["단서"], incompatible: true, level1Sits: ["1:1 면담"], breakAction: "질문 먼저",
    },
  });
  await db.habitTarget.createMany({ data: [30, 50, 70].map((v, i) => ({ orgId, leaderId, habitId: h.id, level: i + 1, kind: "pct", value: v, fromDay: 1, recommended: false, recKind: "pct", recValue: v })) });
  if (makeChecks && endKind === "GOAL") {
    for (const [i, d] of [28, 56, 84].entries()) await db.habitCheck.create({ data: { orgId, leaderId, habitId: h.id, round: i + 1, dueDay: endedDay + d } });
  }
  return h;
}

export async function cleanOrg(db, orgId) {
  await db.organization.deleteMany({ where: { id: orgId } });
}

// ───── 명령줄 ─────
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, a, b] = process.argv.slice(2);
  const db = connect();
  try {
    if (cmd === "fixture") { const f = await createFixture(db, { tag: a }); console.log(JSON.stringify({ org: f.org.id, hr: f.hr.email, leaders: f.leaders.map((l) => l.email), password: PASSWORD })); }
    else if (cmd === "day") { await setToday(db, a, Number(b)); console.log("ok"); }
    else if (cmd === "clean") { await cleanOrg(db, a); console.log("ok"); }
    else console.log("사용법: fixture <태그> | day <계획id> <N> | clean <회사id>");
  } finally { await db.$disconnect(); }
}
