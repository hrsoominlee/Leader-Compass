// AI 사용 한도 점검(docs/specs/2026-12-15-ai-safeguards.md). DB 사용, 실제 AI 호출 없음.
// 실행: cd app && npm run check:ai-limits
// 가상 회사를 만들어 확인하고 끝에 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import { chatGate, orgGate, kstDayStart, kstMonthStart, withAi, recordUsage, CHAT_BUSY_SEC } from "../src/lib/ai-limits";
import { aiText } from "../src/lib/ai";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const tag = crypto.randomBytes(4).toString("hex");
const minAgo = (m: number) => new Date(Date.now() - m * 60_000);
const src = (p: string) => fs.readFileSync(path.join(__dirname, "../src", p), "utf8");

async function main() {
  // 한국 시간 경계
  ok(kstDayStart(new Date("2026-12-15T15:30:00Z")).toISOString() === "2026-12-15T15:00:00.000Z", "한국 16일 00:30이면 오늘 시작은 16일 0시(UTC 15일 15시)");
  ok(kstDayStart(new Date("2026-12-15T14:30:00Z")).toISOString() === "2026-12-14T15:00:00.000Z", "한국 15일 23:30이면 오늘 시작은 15일 0시");
  ok(kstMonthStart(new Date("2026-12-31T16:00:00Z")).toISOString() === "2026-12-31T15:00:00.000Z", "한국 1월 1일 01시면 이번 달 시작은 1월 1일 0시");

  const A = await db.organization.create({ data: { name: `한도점검A-${tag}` } });
  const B = await db.organization.create({ data: { name: `한도점검B-${tag}` } });
  const mk = (orgId: string, n: string) => db.user.create({ data: { orgId, email: `${n}-${tag}@example.com`, name: n, role: "LEADER" } });
  try {
    const L = await mk(A.id, "리더1"), L2 = await mk(A.id, "리더2"), LB = await mk(B.id, "리더B");
    process.env.AI_CHAT_PER_DAY = "3"; process.env.AI_CHAT_PER_MONTH = "1000"; process.env.AI_ORG_CHAT_PER_MONTH = "100000";

    let g = await chatGate(L);
    ok(g.ok && g.leftToday === 3, "처음에는 질문 가능, 오늘 남은 3번");

    await db.chatMessage.create({ data: { leaderId: L.id, role: "me", text: "질문1" } });
    g = await chatGate(L);
    ok(!g.ok && /앞 질문/.test(g.reason), `답을 기다리는 ${CHAT_BUSY_SEC}초 안에는 새 질문을 막음`);
    await db.chatMessage.create({ data: { leaderId: L.id, role: "bot", text: "답1" } });
    g = await chatGate(L);
    ok(g.ok && g.leftToday === 2, "답이 오면 다시 질문 가능, 남은 2번");

    // 오래된 질문(답 없이 2분 지남)은 막지 않음
    await db.chatMessage.create({ data: { leaderId: L.id, role: "me", text: "질문2", createdAt: minAgo(2) } });
    await db.chatMessage.create({ data: { leaderId: L.id, role: "me", text: "질문3", createdAt: minAgo(3) } });
    g = await chatGate(L);
    ok(!g.ok && /오늘 질문 3번/.test(g.reason), "하루 3번을 채우면 막고 내일 다시 열린다고 안내");

    // 어제(한국 시간) 질문은 오늘 수에 넣지 않음
    const y = new Date(kstDayStart().getTime() - 60_000);
    await db.chatMessage.create({ data: { leaderId: L2.id, role: "me", text: "어제 질문", createdAt: y } });
    await db.chatMessage.create({ data: { leaderId: L2.id, role: "bot", text: "어제 답", createdAt: y } });
    g = await chatGate(L2);
    ok(g.ok && g.leftToday === 3, "어제 질문은 오늘 한도에 들어가지 않음");

    // 한 달 한도, 회사 한 달 한도
    process.env.AI_CHAT_PER_MONTH = "3";
    g = await chatGate(L);
    ok(!g.ok && /이번 달 질문 3번/.test(g.reason), "한 달 한도를 채우면 막음");
    process.env.AI_CHAT_PER_MONTH = "1000"; process.env.AI_CHAT_PER_DAY = "100"; process.env.AI_ORG_CHAT_PER_MONTH = "4";
    g = await chatGate(L2);
    ok(!g.ok && /회사 전체/.test(g.reason), "회사 전체 한 달 한도를 채우면 같은 회사 다른 리더도 막음");
    g = await chatGate(LB);
    ok(g.ok, "다른 회사 리더는 영향 없음");
    process.env.AI_ORG_CHAT_PER_MONTH = "100000";

    // HR 쪽 하루 한도
    process.env.AI_ORG_HR_PER_DAY = "2";
    await withAi({ orgId: A.id, kind: "summary" }, async () => {});
    await recordUsage({ orgId: A.id, kind: "summary" }, 100, 50, true);
    await recordUsage({ orgId: A.id, kind: "chat", userId: L.id }, 100, 50, true);
    let og = await orgGate(A.id);
    ok(og.ok && og.leftToday === 1, "코칭 사용은 HR 하루 한도에 넣지 않음");
    await recordUsage({ orgId: A.id, kind: "survey" }, 100, 50, false);
    og = await orgGate(A.id);
    ok(!og.ok && /AI 작업 2번/.test(og.reason), "HR 하루 한도를 채우면 막음(실패한 호출도 셈)");
    ok((await orgGate(B.id)).ok, "다른 회사는 영향 없음");

    // 한도에 걸리면 AI를 부르지 않고 이유를 돌려줌(가짜 키로도 네트워크에 나가지 않음)
    const key = process.env.ANTHROPIC_API_KEY; process.env.ANTHROPIC_API_KEY = "test-not-a-key";
    const { lastAiResult } = await import("../src/lib/ai");
    const before = await db.aiUsage.count({ where: { orgId: A.id } });
    const t = await withAi({ orgId: A.id, userId: null, kind: "survey" }, () => aiText("s", "u", 10));
    ok(t === null && lastAiResult()?.limited === true && /AI 작업/.test(lastAiResult()?.error ?? ""), "한도에 걸린 HR 작업은 AI를 부르지 않고 이유를 남김");
    ok((await db.aiUsage.count({ where: { orgId: A.id } })) === before, "부르지 않은 호출은 사용량에 남기지 않음");
    if (key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = key;

    // 사용자를 지우면 사용량은 남고 사람 연결만 끊김(내용은 원래 저장 안 함)
    await db.user.delete({ where: { id: L.id } });
    ok((await db.aiUsage.count({ where: { orgId: A.id, kind: "chat", userId: null } })) === 1, "리더 삭제 뒤 사용량 줄은 사람 연결 없이 남음");

    // 코드 점검
    const act = src("app/me/actions.ts");
    const body = act.slice(act.indexOf("export async function sendChat"), act.indexOf("export async function askHR"));
    ok(body.indexOf("chatGate(u)") > 0 && body.indexOf("chatGate(u)") < body.indexOf("db.chatMessage.create"), "sendChat: 질문 저장 전에 한도 확인");
    ok(/withAi\(\{ orgId: u\.orgId, userId: u\.id, kind: "chat" \}/.test(body), "sendChat: AI 호출을 사용량 기록으로 감쌈");
    ok(/filter\(\(m\) => m\.text !== CHAT_FALLBACK\)/.test(body), "sendChat: 연결 실패 안내문은 대화 맥락에서 뺌");
    const hr = src("app/hr/actions.ts");
    ok(["mapping", "summary", "survey"].every((k) => hr.includes(`kind: "${k}"`)), "HR 액션의 AI 호출 3곳(열 맞추기, 결과지 요약, 문항 만들기)을 감쌈");
    ok(src("app/me/profile/page.tsx").includes('kind: "synthesis"'), "내 프로필 진단 종합 해석도 감쌈");
    ok(/timeout/.test(src("lib/ai.ts")) && /maxRetries: 2/.test(src("lib/ai.ts")), "AI 호출에 시간 제한과 재시도");
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [A.id, B.id] } } });
  }
  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
