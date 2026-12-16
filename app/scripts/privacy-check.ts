// 처리방침과 코드 차이(docs/legal/2026-12-09-data-flow.md 7절) 서버 쪽 점검: G1 리더·회사 삭제와 계약 종료 파기,
// G2 보관 기간 정리, G3 설문 응답과 응답자 분리, G5 HR 대화 열람 기록. DB 사용, AI 없음.
// 실행: cd app && npm run check:privacy
// 가상 회사 둘을 만들어 확인하고 끝에 지운다. 보관 기간 정리는 실제 시각으로 돌리고, 확인용 줄만 날짜를 앞당겨 만든다
// (다른 데이터는 기한 안이라 지워지지 않는다). 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import * as RT from "../src/lib/retention";
import { deleteLeader, setContractEnded } from "../src/lib/erase";
import { chatAccessLog, hrViewLeaderChats, CHAT_VIEW_DEDUP_MIN } from "../src/lib/audit";
import { closeAndAggregate, submitRaterAnswers } from "../src/lib/survey";
import { cronAuthorized } from "../src/lib/cron";
import { leaderBlocked } from "../src/lib/auth";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const DAY = 864e5;
const tag = crypto.randomBytes(4).toString("hex");
const tok = () => crypto.randomBytes(16).toString("base64url");
const ago = (d: number) => new Date(Date.now() - d * DAY);
const src = (p: string) => fs.readFileSync(path.join(__dirname, "../src", p), "utf8");
const strip = (t: string) => t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

// 리더 한 명과 그 리더에 걸린 거의 모든 표에 한 줄 이상
async function seedLeader(orgId: string, name: string, email: string) {
  const L = await db.user.create({ data: { orgId, email, name, role: "LEADER", employeeNo: `E-${tag}-${name}`, inviteToken: tok(), pulseEmails: [`t1-${email}`] } });
  await db.session.create({ data: { id: tok(), userId: L.id, expiresAt: new Date(Date.now() + DAY) } });
  const sv = await db.survey.create({ data: { orgId, source: "HR", title: "점검 설문", status: "LIVE", questions: { create: [{ order: 0, text: "문항", dim: "comm" }] } }, include: { questions: true } });
  const t = await db.surveyTarget.create({ data: { surveyId: sv.id, leaderId: L.id } });
  const rater = await db.rater.create({ data: { targetId: t.id, email: `r-${email}`, token: tok() } });
  await submitRaterAnswers(rater.id, t.id, [{ questionId: sv.questions[0].id, value: 4, text: null }]);
  await db.leaderScore.create({ data: { orgId, leaderId: L.id, source: "HR", refId: sv.id, label: "x", dim: "comm", others: 4 } });
  await db.leaderComment.create({ data: { orgId, leaderId: L.id, source: "HR", refId: sv.id, text: "코멘트" } });
  await db.chatMessage.createMany({ data: [{ leaderId: L.id, role: "me", text: "기록된 질문", logged: true }, { leaderId: L.id, role: "me", text: "기록 안 된 질문", logged: false }] });
  const h = await db.habit.create({ data: { orgId, leaderId: L.id, oldB: "a", newB: "b", metric: "m" } });
  await db.habitLog.create({ data: { habitId: h.id, day: 1, done: 1 } });
  await db.habitAbc.create({ data: { orgId, leaderId: L.id, habitId: h.id, day: 1, kind: "OBS", when: "am", a: "a", b: "b", c: "c" } });
  const sup = await db.supporter.create({ data: { orgId, leaderId: L.id, habitId: h.id, name: "지지자", email: `s-${email}` } });
  await db.supporterBlock.create({ data: { orgId, leaderId: L.id, emailHmac: tok() } });
  await db.supporterMailLog.create({ data: { orgId, habitId: h.id, supporterId: sup.id, kind: "INVITE", dueAt: new Date() } });
  await db.reminderSetting.create({ data: { orgId, leaderId: L.id } });
  await db.reminderItem.create({ data: { orgId, leaderId: L.id, habitId: h.id, kind: "CUE", at: new Date(), text: "알림" } });
  const file = await db.diagnosticFile.create({ data: { orgId, fileName: "x.pdf", mime: "application/pdf", size: 1, keyId: "k1", iv: Buffer.alloc(12), tag: Buffer.alloc(16), data: Buffer.from("x"), expiresAt: new Date(Date.now() + DAY) } });
  const d = await db.diagnostic.create({ data: { orgId, leaderId: L.id, name: "점검 진단", kind: "FILE", fileId: file.id } });
  await db.diagnosticScore.create({ data: { orgId, diagnosticId: d.id, scaleLabel: "척도", scoreType: "percentile", value: 50 } });
  await db.inquiry.create({ data: { orgId, leaderId: L.id, text: "문의" } });
  const pr = await db.pulseRound.create({ data: { orgId, leaderId: L.id, no: 1, invites: { create: [{ email: `p-${email}`, token: tok() }] }, answers: { create: [{ q: 1, value: 4 }] } }, include: { invites: true } });
  await db.outboxMail.createMany({ data: [
    { orgId, to: email, subject: "초대", body: "b", link: `http://x/invite/${L.inviteToken}` },
    { orgId, to: `r-${email}`, subject: "설문", body: "b", link: `http://x/r/${rater.token}` },
    { orgId, to: `p-${email}`, subject: "펄스", body: "b", link: `http://x/p/${pr.invites[0].token}` },
    { orgId, to: `other-${email}`, subject: "링크 없는 팀원 메일", body: "b", link: "", leaderId: L.id, team: true },
  ] });
  await db.loginAttempt.create({ data: { email, ok: false } });
  return { L, sv, t, rater, h, file, d, pr };
}

async function leaderCounts(orgId: string, leaderId: string, email: string, fileId: string) {
  const w = { leaderId };
  return {
    user: await db.user.count({ where: { id: leaderId } }),
    session: await db.session.count({ where: { userId: leaderId } }),
    target: await db.surveyTarget.count({ where: w }),
    rater: await db.rater.count({ where: { target: w } }),
    response: await db.response.count({ where: { target: w } }),
    score: await db.leaderScore.count({ where: w }), comment: await db.leaderComment.count({ where: w }),
    chat: await db.chatMessage.count({ where: w }), habit: await db.habit.count({ where: w }),
    habitLog: await db.habitLog.count({ where: { habit: w } }), abc: await db.habitAbc.count({ where: w }),
    supporter: await db.supporter.count({ where: w }), block: await db.supporterBlock.count({ where: w }),
    supLog: await db.supporterMailLog.count({ where: { habit: w } }),
    remSet: await db.reminderSetting.count({ where: w }), remItem: await db.reminderItem.count({ where: w }),
    diag: await db.diagnostic.count({ where: w }), diagScore: await db.diagnosticScore.count({ where: { diagnostic: w } }),
    file: await db.diagnosticFile.count({ where: { id: fileId } }),
    inquiry: await db.inquiry.count({ where: w }), pulse: await db.pulseRound.count({ where: w }),
    outbox: await db.outboxMail.count({ where: { orgId, OR: [{ leaderId }, { to: { endsWith: email } }] } }),
    login: await db.loginAttempt.count({ where: { email } }),
    chatView: await db.auditLog.count({ where: { orgId, action: "CHAT_VIEW", targetId: leaderId } }),
  };
}

async function main() {
  const A = await db.organization.create({ data: { name: `점검A-${tag}`, chatLogging: true } });
  const B = await db.organization.create({ data: { name: `점검B-${tag}`, chatLogging: true } });
  try {
    const hrA = await db.user.create({ data: { orgId: A.id, email: `hra-${tag}@example.com`, name: "가상HR가", role: "HR" }, include: { org: true } });
    const hrB = await db.user.create({ data: { orgId: B.id, email: `hrb-${tag}@example.com`, name: "가상HR나", role: "HR" }, include: { org: true } });
    const actA = { id: hrA.id, name: hrA.name, role: hrA.role, orgId: A.id }, actB = { id: hrB.id, name: hrB.name, role: hrB.role, orgId: B.id };
    const x = await seedLeader(A.id, "가상리더하나", `l1-${tag}@example.com`);
    const y = await seedLeader(A.id, "가상리더둘", `l2-${tag}@example.com`);
    const z = await seedLeader(B.id, "다른회사리더", `l3-${tag}@example.com`);

    /* ───── G5 HR 대화 열람 기록 ───── */
    ok((await hrViewLeaderChats(hrB, x.L.id)) === null, "G5: 다른 회사 HR은 리더 대화를 열 수 없음(null)");
    ok((await db.auditLog.count({ where: { targetId: x.L.id } })) === 0, "G5: 다른 회사 HR 시도는 열람 기록도 남지 않음");
    const leaderAsActor = await db.user.findUniqueOrThrow({ where: { id: y.L.id }, include: { org: true } });
    ok((await hrViewLeaderChats(leaderAsActor, x.L.id)) === null, "G5: 리더 계정으로는 다른 리더 대화를 열 수 없음");
    const v1 = await hrViewLeaderChats(hrA, x.L.id);
    ok(v1 && !v1.blocked && v1.msgs.length === 1 && v1.msgs[0].text === "기록된 질문", "G5: 같은 회사 HR은 기록 정책 때 쓴 대화(logged)만 봄");
    ok((await db.auditLog.count({ where: { orgId: A.id, action: "CHAT_VIEW", targetId: x.L.id, actorId: hrA.id } })) === 1, "G5: 열람하면 CHAT_VIEW 기록 1건(누가·언제·어느 리더)");
    await hrViewLeaderChats(hrA, x.L.id);
    ok((await db.auditLog.count({ where: { action: "CHAT_VIEW", targetId: x.L.id } })) === 1, `G5: ${CHAT_VIEW_DEDUP_MIN}분 안에 다시 열면 기록을 늘리지 않음`);
    await hrViewLeaderChats(hrA, x.L.id, new Date(Date.now() + (CHAT_VIEW_DEDUP_MIN + 1) * 6e4));
    ok((await db.auditLog.count({ where: { action: "CHAT_VIEW", targetId: x.L.id } })) === 2, `G5: ${CHAT_VIEW_DEDUP_MIN}분이 지나 다시 열면 새로 기록`);
    const log = await chatAccessLog(A.id, x.L.id);
    ok(log.length === 2 && log.every((r) => r.viewer === "가상HR가" && r.at instanceof Date) && Object.keys(log[0]).sort().join() === "at,viewer", "G5: 리더 본인용 열람 목록 = 본 사람 이름과 시각만");
    ok((await chatAccessLog(B.id, x.L.id)).length === 0 && (await chatAccessLog(A.id, y.L.id)).length === 0, "G5: 열람 목록도 회사·리더로 거름");
    await db.organization.update({ where: { id: A.id }, data: { chatLogging: false } });
    const hrA2 = await db.user.findUniqueOrThrow({ where: { id: hrA.id }, include: { org: true } });
    const v2 = await hrViewLeaderChats(hrA2, y.L.id);
    ok(v2?.blocked && v2.msgs.length === 0 && (await db.auditLog.count({ where: { targetId: y.L.id } })) === 0, "G5: 기록 안 함 정책이면 대화를 읽지 않고 열람 기록도 없음");
    await db.organization.update({ where: { id: A.id }, data: { chatLogging: true } });
    const page = strip(src("app/hr/leaders/[id]/chat/page.tsx"));
    ok(/hrViewLeaderChats\(hr, id\)/.test(page) && !/chatMessage/.test(page), "G5: HR 대화 화면은 열람 기록 함수로만 대화를 읽음");
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    ok(walk(path.join(__dirname, "../src/app/hr")).every((f) => !/chatMessage/.test(strip(fs.readFileSync(f, "utf8")))), "G5: HR 경로 어디에서도 chatMessage를 직접 읽지 않음");

    /* ───── G3 응답과 응답자 분리 ───── */
    const respModel = Prisma.dmmf.datamodel.models.find((m) => m.name === "Response")!;
    const raterModel = Prisma.dmmf.datamodel.models.find((m) => m.name === "Rater")!;
    ok(!respModel.fields.some((f) => /rater/i.test(f.name) && f.name !== "fromRater") && respModel.fields.some((f) => f.name === "fromRater"), "G3: Response에 응답자 칸(raterId·rater) 없음, fromRater만");
    ok(!raterModel.fields.some((f) => f.type === "Response"), "G3: Rater에서 응답으로 가는 관계 없음");
    ok(respModel.fields.find((f) => f.name === "id")?.default && JSON.stringify(respModel.fields.find((f) => f.name === "id")!.default).includes("uuid"), "G3: 응답 id는 무작위 uuid(만든 시각이 들어 있지 않음)");
    const nonUuid = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "Response" WHERE id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'`;
    ok(Number(nonUuid[0].n) === 0, "G3: 기존 응답 id도 모두 무작위 uuid로 바뀜(마이그레이션)");
    const cols = await db.$queryRaw<{ c: string }[]>`SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'Response'`;
    ok(!cols.some((c) => /rater/i.test(c.c) && c.c !== "fromRater"), "G3: DB 표에도 raterId 열 없음");
    // 설문 하나, 팀원 3명 + 본인, 같은 링크로 두 번(동시에) 제출
    const sv = await db.survey.create({ data: { orgId: A.id, source: "HR", title: "G3 설문", status: "LIVE", questions: { create: [{ order: 0, text: "q1", dim: "comm" }, { order: 1, text: "c", dim: "cmt", open: true }] } }, include: { questions: { orderBy: { order: "asc" } } } });
    const tg = await db.surveyTarget.create({ data: { surveyId: sv.id, leaderId: y.L.id } });
    const rs = await Promise.all([1, 2, 3].map((i) => db.rater.create({ data: { targetId: tg.id, email: `g3-${i}-${tag}@example.com`, token: tok() } })));
    const [q1, qc] = sv.questions;
    const ans = (v: number, t: string | null) => [{ questionId: q1.id, value: v, text: null }, { questionId: qc.id, value: null, text: t }];
    const twice = await Promise.all([submitRaterAnswers(rs[0].id, tg.id, ans(2, "첫째")), submitRaterAnswers(rs[0].id, tg.id, ans(5, "둘째"))]);
    ok(twice.filter(Boolean).length === 1 && (await db.response.count({ where: { targetId: tg.id } })) === 2, "G3: 같은 링크로 동시에 두 번 제출해도 응답은 한 번만 저장");
    ok((await submitRaterAnswers(rs[0].id, tg.id, ans(1, null))) === false, "G3: 제출한 링크로 다시 제출하면 저장하지 않음");
    ok((await submitRaterAnswers(rs[1].id, z.t.id, ans(1, null))) === false, "G3: 다른 설문 대상(다른 회사)에 응답을 쓸 수 없음");
    await submitRaterAnswers(rs[1].id, tg.id, ans(4, "둘째 의견"));
    await submitRaterAnswers(rs[2].id, tg.id, ans(3, null));
    await db.response.create({ data: { targetId: tg.id, questionId: q1.id, value: 1, fromRater: false } }); // 본인
    const stored = await db.response.findMany({ where: { targetId: tg.id } });
    ok(stored.every((r) => Object.keys(r).sort().join() === "fromRater,id,questionId,targetId,text,value"), "G3: 저장된 응답에는 응답자를 가리키는 값이 없음");
    const agg = await closeAndAggregate(sv.id);
    const sc = await db.leaderScore.findFirst({ where: { orgId: A.id, leaderId: y.L.id, refId: sv.id, dim: "comm" } });
    // 동시 제출 두 건 중 어느 쪽이 저장될지는 경쟁으로 정해진다(2점·"첫째" 또는 5점·"둘째"). 저장된 쪽으로 기대값을 계산한다.
    const first = stored.find((r) => r.fromRater && r.questionId === q1.id && (r.value === 2 || r.value === 5))!;
    const won = first.value === 2 ? "첫째" : "둘째";
    const avg = Math.round(((first.value ?? 0) + 4 + 3) / 3 * 100) / 100;
    ok(agg[0]?.applied && agg[0].raters === 3 && Math.abs((sc?.others ?? 0) - avg) < 0.01 && sc!.self === 1 && sc!.raters === 3, `G3: 마감 집계 유지(팀원 3명 평균 ${avg}, 본인 1, 응답 수 3)`);
    const cm = await db.leaderComment.findMany({ where: { orgId: A.id, leaderId: y.L.id, refId: sv.id } });
    ok(cm.length === 2 && cm.map((c) => c.text).sort().join() === ["둘째 의견", won].sort().join(), "G3: 팀원 코멘트 집계 유지(2건)");

    /* ───── G2 보관 기간 정리 ───── */
    const rtSrc = src("lib/retention.ts");
    const consts = [...rtSrc.matchAll(/export const ([A-Z_]+_DAYS) = (\d+);/g)];
    ok(consts.length === 7 && consts.every((c) => rtSrc.split(`export const ${c[1]}`)[0].trimEnd().split("\n").slice(-3).join("\n").includes("[확인 필요] 수민님 결정 전 임시값")), "보관 일수 7개가 lib/retention.ts 한 곳에 있고 모두 [확인 필요] 임시값 표시");
    const L = y.L;
    const old = (d: number) => ago(d + 1);
    const oldChat = await db.chatMessage.create({ data: { leaderId: L.id, role: "me", text: "오래된 대화", createdAt: old(RT.CHAT_RETENTION_DAYS) } });
    const newChat = await db.chatMessage.create({ data: { leaderId: L.id, role: "me", text: "최근 대화", createdAt: ago(RT.CHAT_RETENTION_DAYS - 1) } });
    const oBox = await db.outboxMail.create({ data: { orgId: A.id, to: `o1-${tag}@example.com`, subject: "s", body: "b", link: "", createdAt: old(RT.OUTBOX_RETENTION_DAYS) } });
    const oTeam = await db.outboxMail.create({ data: { orgId: A.id, to: `o2-${tag}@example.com`, subject: "s", body: "b", link: "", team: true, createdAt: old(RT.TEAM_EMAIL_RETENTION_DAYS) } });
    const oHr = await db.outboxMail.create({ data: { orgId: A.id, to: `o3-${tag}@example.com`, subject: "s", body: "b", link: "", createdAt: old(RT.TEAM_EMAIL_RETENTION_DAYS) } });
    const la1 = await db.loginAttempt.create({ data: { email: `la-${tag}@example.com`, ok: false, at: old(RT.LOGIN_ATTEMPT_RETENTION_DAYS) } });
    const la2 = await db.loginAttempt.create({ data: { email: `la-${tag}@example.com`, ok: false } });
    await db.survey.update({ where: { id: sv.id }, data: { closedAt: old(RT.TEAM_EMAIL_RETENTION_DAYS) } });
    const oldRound = await db.pulseRound.create({ data: { orgId: A.id, leaderId: L.id, no: 2, sentAt: old(RT.TEAM_EMAIL_RETENTION_DAYS + 14), invites: { create: [{ email: `po-${tag}@example.com`, token: tok(), submittedAt: new Date() }] } } });
    const newRound = await db.pulseRound.create({ data: { orgId: A.id, leaderId: L.id, no: 3, sentAt: ago(10), invites: { create: [{ email: `pn-${tag}@example.com`, token: tok() }] } } });
    const idle = await db.user.create({ data: { orgId: A.id, email: `idle-${tag}@example.com`, name: "멈춘리더", role: "LEADER", pulseOn: false, pulseIdleAt: old(RT.TEAM_EMAIL_RETENTION_DAYS), pulseEmails: [`m-${tag}@example.com`] } });
    const running = await db.user.create({ data: { orgId: A.id, email: `run-${tag}@example.com`, name: "진행리더", role: "LEADER", pulseOn: true, pulseEmails: [`m2-${tag}@example.com`] } });
    const ibOld = await db.importBatch.create({ data: { orgId: A.id, fileName: "a.csv", title: "a", mapping: [], rows: [{ 이메일: "x@example.com" }], createdAt: old(RT.IMPORT_REVIEW_RETENTION_DAYS) } });
    const ibNew = await db.importBatch.create({ data: { orgId: A.id, fileName: "b.csv", title: "b", mapping: [], rows: [{ 이메일: "y@example.com" }] } });
    const auOld = await db.auditLog.create({ data: { orgId: A.id, actorName: "x", actorRole: "HR", action: "CHAT_VIEW", targetId: "none", createdAt: old(RT.AUDIT_LOG_RETENTION_DAYS) } });
    const r = await RT.purgeExpiredRecords();
    const has = async (p: Promise<unknown>) => !!(await p);
    ok(!(await has(db.chatMessage.findUnique({ where: { id: oldChat.id } }))) && (await has(db.chatMessage.findUnique({ where: { id: newChat.id } }))), `G2: 코칭 대화 ${RT.CHAT_RETENTION_DAYS}일 지나면 삭제, 안 지난 것은 남음`);
    ok(!(await has(db.outboxMail.findUnique({ where: { id: oBox.id } }))) && !(await has(db.outboxMail.findUnique({ where: { id: oTeam.id } }))) && (await has(db.outboxMail.findUnique({ where: { id: oHr.id } }))), `G2: 발송함 ${RT.OUTBOX_RETENTION_DAYS}일, 팀원 메일은 ${RT.TEAM_EMAIL_RETENTION_DAYS}일 지나면 삭제`);
    ok(!(await has(db.loginAttempt.findUnique({ where: { id: la1.id } }))) && (await has(db.loginAttempt.findUnique({ where: { id: la2.id } }))), `G2: 로그인 시도 기록 ${RT.LOGIN_ATTEMPT_RETENTION_DAYS}일 지나면 삭제`);
    const rAfter = await db.rater.findMany({ where: { targetId: tg.id } });
    ok(rAfter.length === 3 && rAfter.every((x) => x.email === "" && x.submittedAt), "G2: 마감 뒤 기한 지난 설문 팀원 이메일 비움(제출 여부는 남음)");
    ok((await db.rater.findUniqueOrThrow({ where: { id: x.rater.id } })).email !== "", "G2: 진행 중 설문 팀원 이메일은 남음");
    const inv = await db.pulseInvite.findMany({ where: { roundId: { in: [oldRound.id, newRound.id] } }, include: { round: true } });
    ok(inv.find((i) => i.roundId === oldRound.id)?.email === "" && inv.find((i) => i.roundId === newRound.id)?.email !== "", "G2: 끝난 지 기한 지난 팀 펄스 회차의 팀원 이메일 비움");
    ok((await db.user.findUniqueOrThrow({ where: { id: idle.id } })).pulseEmails.length === 0 && (await db.user.findUniqueOrThrow({ where: { id: running.id } })).pulseEmails.length === 1, "G2: 팀 펄스를 멈춘 지 기한 지난 명단 비움, 진행 중 명단은 남음");
    const [i1, i2] = await Promise.all([db.importBatch.findUniqueOrThrow({ where: { id: ibOld.id } }), db.importBatch.findUniqueOrThrow({ where: { id: ibNew.id } })]);
    ok((i1.rows as unknown[]).length === 0 && i1.rowsClearedAt && (i2.rows as unknown[]).length === 1 && !i2.rowsClearedAt, `G2: 반영 안 한 엑셀 원본 행 ${RT.IMPORT_REVIEW_RETENTION_DAYS}일 지나면 비움`);
    ok(!(await has(db.auditLog.findUnique({ where: { id: auOld.id } }))), `G2: 감사 기록 ${RT.AUDIT_LOG_RETENTION_DAYS}일 지나면 삭제`);
    ok(Object.values(r).every((n) => typeof n === "number"), "G2: 정리 결과는 건수만 돌려줌");
    ok((await db.importBatch.count({ where: { status: "APPLIED", NOT: { rows: { equals: [] } } } })) === 0, "G2: 반영된 엑셀 원본 행은 모두 비어 있음(마이그레이션)");
    const hrAct = strip(src("app/hr/actions.ts"));
    const apply = hrAct.slice(hrAct.indexOf("export async function applyImport"), hrAct.indexOf("export async function", hrAct.indexOf("export async function applyImport") + 10));
    ok(/status: "APPLIED", rows: \[\], rowsClearedAt: new Date\(\)/.test(apply) && /b\.rowsClearedAt \|\| !rows\.length/.test(apply), "G2: 엑셀 반영 즉시 원본 행을 비우고, 비운 뒤 다시 반영은 막음");
    const mailCalls = [...(hrAct + strip(src("lib/pulse.ts"))).matchAll(/queueMail\([\s\S]*?\);/g)].map((m) => m[0]);
    ok(mailCalls.filter((c) => /\/r\/|\/p\//.test(c)).every((c) => /team: true/.test(c) && /leaderId/.test(c)), "G2: 팀원 메일(설문·팀 펄스)은 team·leaderId 표시를 달고 발송함에 쌓임");

    /* ───── G1 리더 삭제 ───── */
    await db.importBatch.update({ where: { id: ibNew.id }, data: { rows: [{ 이메일: x.L.email, 점수: "3" }, { 이메일: y.L.email, 점수: "4" }] } });
    ok((await deleteLeader(A.id, x.L.id, actB)) === null, "G1: 다른 회사 HR(행위자 회사 불일치)은 리더를 지울 수 없음");
    ok((await deleteLeader(B.id, x.L.id, actB)) === null, "G1: 다른 회사 id로는 리더를 찾지 못함");
    ok((await deleteLeader(A.id, x.L.id, { ...actA, role: "LEADER" })) === null, "G1: HR이 아니면 지울 수 없음");
    ok((await deleteLeader(A.id, hrA.id, actA)) === null, "G1: 리더 삭제 함수로 HR 계정은 지울 수 없음");
    const before = await leaderCounts(A.id, x.L.id, x.L.email, x.file.id);
    ok(Object.values(before).every((n) => n > 0), "G1: 삭제 전 리더 데이터가 모든 표에 있음(점검 준비)");
    const yBefore = await leaderCounts(A.id, y.L.id, y.L.email, y.file.id);
    const del = await deleteLeader(A.id, x.L.id, actA);
    const after = await leaderCounts(A.id, x.L.id, x.L.email, x.file.id);
    const left = Object.entries(after).filter(([, n]) => n > 0).map(([k]) => k);
    ok(del && left.length === 0, `G1: 리더 삭제 뒤 남은 데이터 없음(진단·원본 파일·대화·성장 계획·지지자·설문·팀 펄스·메일·로그인 기록·열람 기록)${left.length ? " 남음: " + left.join(",") : ""}`);
    const yAfter = await leaderCounts(A.id, y.L.id, y.L.email, y.file.id);
    ok(JSON.stringify(yAfter) === JSON.stringify(yBefore), "G1: 같은 회사 다른 리더 데이터는 그대로");
    ok((await db.user.count({ where: { id: z.L.id } })) === 1 && (await db.chatMessage.count({ where: { leaderId: z.L.id } })) === 2, "G1: 다른 회사 리더 데이터는 그대로");
    const ib = await db.importBatch.findUniqueOrThrow({ where: { id: ibNew.id } });
    const ibRows = ib.rows as Record<string, string>[];
    ok(ibRows.length === 1 && ibRows[0]["이메일"] === y.L.email && ibRows[0]["점수"] === "4", "G1: 반영 전 엑셀 원본 행에서 지운 리더 줄만 빠짐");
    const delLog = await db.auditLog.findFirst({ where: { orgId: A.id, action: "LEADER_DELETE", targetId: x.L.id } });
    ok(delLog?.actorId === hrA.id && delLog.actorName === hrA.name, "G1: 리더 삭제를 감사 기록에 남김(누가·언제, 리더 이름·이메일 없음)");

    /* ───── G1 계약 종료와 회사 삭제 ───── */
    ok((await setContractEnded(A.id, true, actB)) === null && !(await db.organization.findUniqueOrThrow({ where: { id: A.id } })).contractEndedAt, "G1: 다른 회사 HR은 계약 종료를 기록할 수 없음");
    await setContractEnded(A.id, true, actA);
    ok(!!(await db.organization.findUniqueOrThrow({ where: { id: A.id } })).contractEndedAt && (await db.auditLog.count({ where: { orgId: A.id, action: "CONTRACT_END" } })) === 1, "G1: 계약 종료 시각과 감사 기록");
    await setContractEnded(A.id, false, actA);
    ok(!(await db.organization.findUniqueOrThrow({ where: { id: A.id } })).contractEndedAt && (await db.auditLog.count({ where: { orgId: A.id, action: "CONTRACT_END_CANCEL" } })) === 1, "G1: 계약 종료 취소");
    await setContractEnded(A.id, true, actA);
    {
      const withOrg = (id: string) => db.user.findUniqueOrThrow({ where: { id }, include: { org: true } });
      ok(leaderBlocked(await withOrg(y.L.id)) && !leaderBlocked(await withOrg(hrA.id)) && !leaderBlocked(await withOrg(z.L.id)), "계약 종료 뒤 그 회사 리더만 접속 막힘(HR·다른 회사 리더는 접속)");
    }
    const N = RT.ORG_PURGE_AFTER_CONTRACT_END_DAYS;
    ok((await RT.purgeEndedOrganizations(Date.now() + (N - 1) * DAY)) === 0 && (await db.organization.count({ where: { id: A.id } })) === 1, `G1: 계약 종료 ${N - 1}일째에는 지우지 않음`);
    await db.loginAttempt.create({ data: { email: hrA.email, ok: false } });
    const purged = await RT.purgeEndedOrganizations(Date.now() + (N + 1) * DAY);
    const aLeft = await Promise.all([
      db.organization.count({ where: { id: A.id } }), db.user.count({ where: { orgId: A.id } }), db.survey.count({ where: { orgId: A.id } }),
      db.diagnostic.count({ where: { orgId: A.id } }), db.diagnosticFile.count({ where: { orgId: A.id } }), db.outboxMail.count({ where: { orgId: A.id } }),
      db.importBatch.count({ where: { orgId: A.id } }), db.auditLog.count({ where: { orgId: A.id } }), db.pulseRound.count({ where: { orgId: A.id } }),
      db.chatMessage.count({ where: { leaderId: y.L.id } }), db.response.count({ where: { targetId: tg.id } }), db.loginAttempt.count({ where: { email: hrA.email } }),
    ]);
    ok(purged === 1 && aLeft.every((n) => n === 0), `G1: 계약 종료 ${N}일이 지나면 회사 전체 삭제(사용자·설문·응답·진단·원본·메일·엑셀·감사 기록·대화·로그인 기록) [${aLeft.join(",")}]`);
    ok((await db.organization.count({ where: { id: B.id } })) === 1 && (await db.user.count({ where: { orgId: B.id } })) === 2, "G1: 다른 회사는 그대로");

    /* ───── 하루 1번 작업 보호와 서버 액션 권한 ───── */
    const req = (h?: string) => new Request("http://x/api/cron/retention", h ? { headers: { authorization: h } } : undefined);
    const saved = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    ok(!cronAuthorized(req()) && !cronAuthorized(req("Bearer ")) && !cronAuthorized(req("Bearer undefined")), "하루 1번 작업: CRON_SECRET이 없으면 모두 거부");
    process.env.CRON_SECRET = "check-secret";
    ok(!cronAuthorized(req()) && !cronAuthorized(req("Bearer wrong")) && cronAuthorized(req("Bearer check-secret")), "하루 1번 작업: 맞는 비밀값만 통과");
    if (saved === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = saved;
    const cronDir = path.join(__dirname, "../src/app/api/cron");
    const routes = fs.readdirSync(cronDir);
    ok(routes.includes("retention") && routes.every((d) => /if \(!cronAuthorized\(req\)\) return NextResponse\.json\(\{ error: "unauthorized" \}, \{ status: 401 \}\);/.test(fs.readFileSync(path.join(cronDir, d, "route.ts"), "utf8"))), `하루 1번 작업 ${routes.length}개 모두 첫 줄에서 CRON_SECRET 확인`);
    const vj = JSON.parse(fs.readFileSync(path.join(__dirname, "../vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] };
    ok(vj.crons.some((c) => c.path === "/api/cron/retention") && vj.crons.every((c) => /^\d+ \d+ \* \* \*$/.test(c.schedule)) && routes.every((d) => vj.crons.some((c) => c.path === `/api/cron/${d}`)), "vercel.json: 정리 작업 등록, 모두 하루 1번(Hobby 플랜)");
    const fnBody = (name: string) => { const i = hrAct.indexOf(`export async function ${name}`); return hrAct.slice(i, hrAct.indexOf("\n}", i)); };
    const acts = ["deleteLeaderAction", "endContractAction", "cancelContractEndAction", "deleteOrganizationAction"];
    ok(acts.every((a) => /^export async function \w+\([^)]*\) \{\n  const hr = await requireHR\(\);/.test(fnBody(a))), "G1 서버 액션 4개 모두 첫 줄 requireHR");
    ok(/s\(f, "confirm", 100\) !== l!\.name/.test(fnBody("deleteLeaderAction")) && /orgId: hr\.orgId, role: "LEADER"/.test(fnBody("deleteLeaderAction")), "G1: 리더 삭제는 회사로 거르고 리더 이름 확인을 받음");
    ok(/!hr\.org\.contractEndedAt/.test(fnBody("deleteOrganizationAction")) && /confirm2/.test(fnBody("deleteOrganizationAction")), "G1: 회사 즉시 삭제는 계약 종료 기록 뒤, 회사 이름과 '삭제' 확인");
    const all = strip(src("lib/erase.ts") + src("lib/retention.ts") + src("lib/audit.ts") + src("lib/cron.ts"));
    ok(!/\$queryRawUnsafe|\$executeRawUnsafe|console\.log/.test(all), "삭제·정리·기록 코드에 원시 SQL·로그 출력 없음");
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [A.id, B.id] } } });
    await db.loginAttempt.deleteMany({ where: { email: { contains: tag } } });
  }
  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
