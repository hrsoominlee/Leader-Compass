// AI 코칭 답 평가 점검(docs/design/2026-12-16-coach-feedback.md). DB 사용, AI 호출 없음.
// 실행: cd app && npm run check:feedback
// 가상 회사를 만들어 확인하고 끝에 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import { rateAnswer, orgFeedbackSummary, CHAT_FALLBACK, FEEDBACK_MIN_LEADERS } from "../src/lib/chat-feedback";
import { deleteLeader } from "../src/lib/erase";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const tag = crypto.randomBytes(4).toString("hex");
const src = (p: string) => fs.readFileSync(path.join(__dirname, "../src", p), "utf8");

async function main() {
  const A = await db.organization.create({ data: { name: `평가점검A-${tag}` } });
  const B = await db.organization.create({ data: { name: `평가점검B-${tag}` } });
  try {
    const hr = await db.user.create({ data: { orgId: A.id, email: `hr-${tag}@example.com`, name: "HR", role: "HR" } });
    const Ls = await Promise.all([1, 2, 3, 4].map((i) => db.user.create({ data: { orgId: A.id, email: `l${i}-${tag}@example.com`, name: `리더${i}`, role: "LEADER" } })));
    const LB = await db.user.create({ data: { orgId: B.id, email: `lb-${tag}@example.com`, name: "리더B", role: "LEADER" } });
    const bot = (leaderId: string, text = "가상 답입니다.\n근거: 없음") => db.chatMessage.create({ data: { leaderId, role: "bot", text } });
    const me = await db.chatMessage.create({ data: { leaderId: Ls[0].id, role: "me", text: "질문" } });
    const m1 = await bot(Ls[0].id), m2 = await bot(Ls[1].id), m3 = await bot(Ls[2].id), fb = await bot(Ls[0].id, CHAT_FALLBACK), mB = await bot(LB.id);

    ok(!(await rateAnswer(Ls[1], m1.id, "up")), "다른 리더의 답은 평가할 수 없음");
    ok(!(await rateAnswer(LB, m1.id, "up")), "다른 회사 리더는 평가할 수 없음");
    ok(!(await rateAnswer(Ls[0], me.id, "up")), "내 질문(리더 말풍선)은 평가할 수 없음");
    ok(!(await rateAnswer(Ls[0], fb.id, "down")), "연결 실패 안내는 평가할 수 없음");

    ok(await rateAnswer(Ls[0], m1.id, "down", ["long", "long", "hack", "fit"]), "아쉬워요와 이유 저장");
    let f = await db.chatFeedback.findUnique({ where: { messageId: m1.id } });
    ok(f && !f.helpful && f.reasons.join(",") === "long,fit" && f.orgId === A.id, "이유는 정해진 코드만, 중복 없이");
    await rateAnswer(Ls[0], m1.id, "up", ["long"]);
    f = await db.chatFeedback.findUnique({ where: { messageId: m1.id } });
    ok(f?.helpful && f.reasons.length === 0 && (await db.chatFeedback.count({ where: { messageId: m1.id } })) === 1, "바꾸면 덮어쓰고, 도움이 됐어요에는 이유 없음");

    let s = await orgFeedbackSummary(A.id);
    ok(s.cur.hidden && s.cur.rate === null && s.cur.up === 0 && s.cur.leaders === 1, `평가한 리더 ${FEEDBACK_MIN_LEADERS}명 미만이면 비율·건수 가림`);
    await rateAnswer(Ls[1], m2.id, "up");
    await rateAnswer(Ls[2], m3.id, "down", ["generic"]);
    s = await orgFeedbackSummary(A.id);
    ok(!s.cur.hidden && s.cur.rate === 67 && s.cur.up === 2 && s.cur.down === 1 && s.cur.leaders === 3 && s.totalLeaders === 4, "3명이면 회사 합계 공개(67%, 2·1건, 리더 3/4명)");
    ok(!JSON.stringify(s).includes("generic") && !JSON.stringify(s).includes(Ls[0].id), "HR 합계에 이유 코드·리더 id 없음");
    await rateAnswer(LB, mB.id, "up");
    ok((await orgFeedbackSummary(A.id)).cur.up === 2, "다른 회사 평가는 섞이지 않음");

    ok(await rateAnswer(Ls[2], m3.id, "none"), "같은 버튼 다시 누르면 취소");
    ok((await db.chatFeedback.count({ where: { messageId: m3.id } })) === 0 && (await orgFeedbackSummary(A.id)).cur.hidden, "취소하면 지워지고 다시 3명 미만이라 가림");

    await deleteLeader(A.id, Ls[0].id, { id: hr.id, orgId: A.id, role: "HR", name: hr.name });
    ok((await db.chatFeedback.count({ where: { leaderId: Ls[0].id } })) === 0, "리더를 지우면 그 리더의 평가도 지워짐");

    const page = src("app/me/coach/page.tsx");
    ok(page.includes("AI 답변") && page.includes("답은 AI가 만들어요"), "코칭 화면에 AI 답 표시와 사전 안내");
    ok(!src("app/hr/report/page.tsx").includes("reasons"), "HR 리포트 화면은 이유를 읽지 않음");
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [A.id, B.id] } } });
  }
  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  if (fail) process.exitCode = 1;
}
main().finally(() => db.$disconnect());
