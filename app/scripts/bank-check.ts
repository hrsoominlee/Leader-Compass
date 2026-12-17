// 문항 은행(Q)·측정 목표 AI 문항의 AI 밖 부분(G)·코칭 사용량(U) 점검. 기획 docs/specs/2026-12-16-hr-admin-feedback.md 1~3절 수락 기준.
// 실행: cd app && npm run check:bank. DB 사용, 실제 AI 호출 없음(AI 답은 가짜 JSON으로 정리·저장 길만 본다).
// 가상 회사 둘을 만들어 확인하고 끝에 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import {
  BANK_TEXT_MAX, SEED_FOLDER, aiFolderName, bankDeletePreview, bankForPicking, confirmBankQuestions, createBankQuestion, createFolder,
  deleteBankQuestions, deleteFolder, ensureBank, getBankQuestion, listBank, moveBankQuestions, pickBankQuestions, renameFolder,
  saveGeneratedItems, updateBankQuestion,
} from "../src/lib/bank";
import { blockedGoal, effectivePer, generateFromGoals, goalUser, parseGoals, toGoalItems } from "../src/lib/bank-gen";
import { itemChecks } from "../src/lib/item-checks";
import { BANK, genUser } from "../src/lib/survey-gen";
import { withAi, LIMITS } from "../src/lib/ai-limits";
import { USAGE_NOTE, coachUsage, usagePeriod } from "../src/lib/coach-usage";
import { GOAL_FIXTURES, goalChecks } from "./survey-checks";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };
const tag = crypto.randomBytes(4).toString("hex");
const src = (p: string) => fs.readFileSync(path.join(__dirname, "../src", p), "utf8");
const strip = (t: string) => t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
// 함수 본문(다음 export까지)
const fnBody = (file: string, name: string) => { const t = src(file); const i = t.indexOf(`export async function ${name}`); const j = t.indexOf("\nexport ", i + 10); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };

async function main() {
  const A = await db.organization.create({ data: { name: `은행점검A-${tag}`, leaderPrinciples: "현장의 목소리를 먼저 듣는 리더" } });
  const B = await db.organization.create({ data: { name: `은행점검B-${tag}` } });
  try {
    const hrA = await db.user.create({ data: { orgId: A.id, email: `hra-${tag}@example.com`, name: "HR가", role: "HR" } });
    const hrB = await db.user.create({ data: { orgId: B.id, email: `hrb-${tag}@example.com`, name: "HR나", role: "HR" } });

    /* ---------- Q1 기본 문항 ---------- */
    let v = await listBank(A.id);
    const seedF = v.folders.find((f) => f.name === SEED_FOLDER);
    ok(seedF && seedF.count === BANK.length && v.total === BANK.length, `Q1: 처음 열면 "${SEED_FOLDER}" 폴더에 ${BANK.length}개(${seedF?.count})`);
    ok(v.questions.every((q) => q.origin === "SEED" && q.status === "READY"), "Q1: 출처 기본(SEED), 사용 가능");
    ok(v.questions.map((q) => q.text).join("|") === BANK.map((q) => q.text).join("|"), "Q1: 기본 문항 순서 그대로");
    ok(v.questions.filter((q) => q.open).length === 1 && v.questions.find((q) => q.open)?.dim === "cmt", "Q1: 주관식 1개(cmt)");
    await Promise.all([ensureBank(A.id), ensureBank(A.id), listBank(A.id)]);
    ok((await db.bankQuestion.count({ where: { orgId: A.id } })) === BANK.length, "Q1: 여러 번·동시에 열어도 한 번만 복사");
    // 모두 지워도 다시 채우지 않음(B로 확인)
    await ensureBank(B.id);
    const bAll = await db.bankQuestion.findMany({ where: { orgId: B.id }, select: { id: true } });
    await deleteBankQuestions(B.id, bAll.map((x) => x.id));
    ok((await listBank(B.id)).total === 0, "Q1: 기본 문항을 모두 지운 회사는 다시 채우지 않음");

    /* ---------- Q6 폴더 ---------- */
    const fP = await createFolder(A.id, "심리적 안전감");
    const fQ = await createFolder(A.id, "위임");
    ok(fP.ok && fQ.ok, "Q6: 폴더 만들기");
    const dupF = await createFolder(A.id, "  심리적   안전감 ");
    ok(!dupF.ok && /같은 이름/.test(dupF.error), "Q6: 같은 이름 폴더 거부(공백 정리 후)");
    ok(!(await createFolder(A.id, "")).ok && !(await createFolder(A.id, "가".repeat(31))).ok, "Q6: 빈 이름·31자 이름 거부");
    const pid = fP.ok ? fP.id : "", qid = fQ.ok ? fQ.id : "";
    const rnDup = await renameFolder(A.id, qid, "심리적 안전감");
    ok(!rnDup.ok && /같은 이름/.test(rnDup.error), "Q6: 이름 바꾸기에서 같은 이름 거부");
    ok((await renameFolder(A.id, qid, "위임과 권한")).ok, "Q6: 이름 바꾸기");
    ok((await createFolder(B.id, "심리적 안전감")).ok, "Q6: 다른 회사는 같은 이름 폴더를 만들 수 있음");

    /* ---------- Q2·Q3 문항 추가 ---------- */
    const add = (text: string, dim: string, folderId: string | null = pid) => createBankQuestion(A.id, hrA.id, { text, dim, folderId });
    const before = (await listBank(A.id)).folders.find((f) => f.id === pid)!.count;
    const a1 = await add("회의에서 반대 의견이 나와도 끝까지 듣는다.", "comm");
    const a2 = await add("결정하기 전에 팀원의 우려를 직접 묻는다.", "comm");
    const a3 = await add("실수를 보고하면 원인보다 다음 조치를 먼저 묻는다.", "grow");
    ok(a1.ok && a2.ok && a3.ok, "Q2: 문항 추가 저장");
    v = await listBank(A.id, { folder: pid });
    ok(v.folders.find((f) => f.id === pid)!.count === before + 3 && v.questions.length === 3, "Q2: 그 폴더 목록에 보이고 개수 +3");
    ok(v.questions.every((q) => q.origin === "HR" && q.status === "READY"), "Q2: 출처 HR, 사용 가능");
    const r4 = await add("듣는다", "comm");
    ok(!r4.ok && r4.errors.text && !r4.errors.dim, "Q3: 4자 문구 거부, 문구 칸 이유");
    const r121 = await add("가".repeat(BANK_TEXT_MAX + 1), "comm");
    ok(!r121.ok && r121.errors.text, "Q3: 121자 문구 거부");
    ok((await add("가".repeat(BANK_TEXT_MAX), "comm")).ok && (await add("다섯글자다", "comm")).ok, "Q3: 5자·120자는 저장");
    const rDim = await add("팀원 의견을 먼저 묻는다.", "");
    ok(!rDim.ok && rDim.errors.dim && !rDim.errors.text, "Q3: 영역 없음 거부, 영역 칸 이유");
    ok(!(await add("팀원 의견을 먼저 묻는다.", "leadership")).ok, "Q3: 모르는 영역 코드 거부");
    const otherFolder = await db.questionFolder.findFirst({ where: { orgId: B.id } });
    const rF = await add("팀원 의견을 먼저 묻는다.", "comm", otherFolder!.id);
    ok(!rF.ok && rF.errors.folder, "Q3·Q11: 다른 회사 폴더에는 넣을 수 없음");
    const openQ = await add("이 리더에게 바라는 행동 하나를 적어 주세요.", "cmt", null);
    ok(openQ.ok && (await getBankQuestion(A.id, openQ.ok ? openQ.id : ""))?.open === true, "Q2: 주관식(cmt) 저장, 분류 없음");
    const id1 = a1.ok ? a1.id : "", id2 = a2.ok ? a2.id : "", id3 = a3.ok ? a3.id : "";

    /* ---------- Q8·Q10 설문에 고르기, Q4 고치기 ---------- */
    const seedIds = (await listBank(A.id, { folder: seedF!.id })).questions.map((q) => q.id);
    const mkSurvey = async (bankIds: string[]) => {
      const qs = await pickBankQuestions(A.id, bankIds);
      return db.survey.create({ data: { orgId: A.id, source: "HR", title: "은행 점검 설문", questions: { create: qs.map((q, i) => ({ order: i, text: q.text, dim: q.dim, open: q.open, bankId: q.bankId })) } }, include: { questions: { orderBy: { order: "asc" } } } });
    };
    // 폴더 A(기본 문항) 전부 + 폴더 B(심리적 안전감) 1개, 일부러 순서를 섞어 보냄
    const sv1 = await mkSurvey([id2, ...[...seedIds].reverse()]);
    ok(sv1.questions.length === seedIds.length + 1, `Q8: 고른 문항 모두 들어감(${sv1.questions.length})`);
    ok(sv1.questions.map((q) => q.bankId).join() === [...seedIds, id2].join(), "Q8: 폴더 순(기본 문항 → 심리적 안전감), 폴더 안 순");
    ok(sv1.questions.every((q) => q.bankId), "Q8: Question.bankId 채워짐");
    const sv2 = await mkSurvey([id1, id2]);
    const used = (await listBank(A.id, { folder: pid })).questions;
    ok(used.find((q) => q.id === id2)?.usedIn === 2 && used.find((q) => q.id === id1)?.usedIn === 1 && used.find((q) => q.id === id3)?.usedIn === 0, "Q10: 쓴 설문 수(2·1·0)");
    const dupPick = await pickBankQuestions(A.id, [id1, id1, id1]);
    ok(dupPick.length === 1, "Q8: 같은 문항을 여러 번 보내도 한 번만");
    const oldText = sv2.questions.find((q) => q.bankId === id2)!.text;
    const up = await updateBankQuestion(A.id, id2, { text: "결정하기 전에 팀원의 걱정을 직접 묻는다.", dim: "comm", folderId: pid });
    ok(up.ok && (await getBankQuestion(A.id, id2))?.text === "결정하기 전에 팀원의 걱정을 직접 묻는다.", "Q4: 은행 문구가 바뀜");
    const sq = await db.question.findMany({ where: { bankId: id2 } });
    ok(sq.length === 2 && sq.every((q) => q.text === oldText), "Q4: 그 문항을 쓴 설문 문구는 그대로");
    const upBad = await updateBankQuestion(A.id, id2, { text: "짧", dim: "comm", folderId: pid });
    ok(!upBad.ok && upBad.errors.text, "Q3: 고치기도 같은 칸 검사");

    /* ---------- Q7 옮기기 ---------- */
    const cnt = async () => { const x = await listBank(A.id); return { p: x.folders.find((f) => f.id === pid)!.count, q: x.folders.find((f) => f.id === qid)!.count, total: x.total }; };
    const c0 = await cnt();
    ok((await moveBankQuestions(A.id, [id1, id2, id3], qid)) === 3, "Q7: 3개 옮김");
    const c1 = await cnt();
    ok(c1.p === c0.p - 3 && c1.q === c0.q + 3 && c1.total === c0.total, "Q7: 두 폴더 개수가 3씩 바뀌고 전체 그대로");
    ok((await moveBankQuestions(A.id, [id1], otherFolder!.id)) === null && (await getBankQuestion(A.id, id1))?.folderId === qid, "Q11: 다른 회사 폴더로 옮기기 거부");
    ok((await moveBankQuestions(A.id, [id3], null)) === 1 && (await listBank(A.id, { folder: "none" })).questions.some((q) => q.id === id3), "Q7: 분류 없음으로 옮기기");

    /* ---------- Q6 폴더 지우기 ---------- */
    const t0 = (await listBank(A.id)).total;
    const df = await deleteFolder(A.id, qid);
    const after = await listBank(A.id);
    ok(df?.moved === 2 && after.total === t0 && !after.folders.some((f) => f.id === qid), "Q6: 폴더 지우기 → 문항은 분류 없음으로, 전체 개수 그대로");
    ok([id1, id2].every((id) => after.questions.find((q) => q.id === id)?.folderId === null), "Q6: 지운 폴더의 문항 folderId null");

    /* ---------- Q5 지우기 ---------- */
    const pv = await bankDeletePreview(A.id, [id1, id3]);
    ok(pv.used === 1 && pv.unused === 1, "Q5: 지우기 전 확인(쓴 문항 1, 안 쓴 문항 1)");
    const del = await deleteBankQuestions(A.id, [id1, id3]);
    ok(del.hard === 1 && del.soft === 1, "Q5: 안 쓴 문항은 지우고 쓴 문항은 숨김");
    ok(!(await db.bankQuestion.findUnique({ where: { id: id3 } })), "Q5: 설문에 안 쓴 문항은 DB에서 사라짐");
    const softRow = await db.bankQuestion.findUnique({ where: { id: id1 } });
    ok(softRow?.deletedAt, "Q5: 쓴 문항은 deletedAt 채워짐");
    const vis = await listBank(A.id);
    const pk = await bankForPicking(A.id);
    const pkAll = [...pk.folders.flatMap((f) => f.questions), ...pk.unfiled];
    ok(!vis.questions.some((q) => q.id === id1) && !pkAll.some((q) => q.id === id1) && (await pickBankQuestions(A.id, [id1])).length === 0, "Q5: 숨긴 문항은 목록·설문 만들기·고르기에 없음");
    ok((await db.question.count({ where: { bankId: id1 } })) === 1, "Q5: 이미 만든 설문 문항은 그대로");
    ok((await updateBankQuestion(A.id, id1, { text: "다시 고치려는 문구입니다.", dim: "comm" })).ok === false, "Q5: 숨긴 문항은 고칠 수 없음");

    /* ---------- G: 측정 목표(AI 밖 부분) ---------- */
    ok(parseGoals("").error && parseGoals("\n  \n").error, "G6: 목표 0줄 거부");
    ok(parseGoals("가".repeat(101)).error?.includes("100자"), "G6: 101자 줄 거부, 이유");
    ok(!parseGoals("가".repeat(100)).error, "G6: 100자 줄은 통과");
    ok(parseGoals("가\n나\n다\n라\n마\n바").error?.includes("5줄"), "G6: 6줄 거부");
    ok(parseGoals("- 피드백 주기\n• 회의 운영\n2. 위임\n1:1 대화").goals.join("|") === "피드백 주기|회의 운영|위임|1:1 대화", "G6: 줄 앞 기호·번호 정리(1:1은 그대로)");
    ok(effectivePer(2, 3) === 3 && effectivePer(5, 5) === 4 && effectivePer(1, 9) === 5 && effectivePer(1, 1) === 2, "G: 목표당 개수 2~5, 척도 합계 20 이하");
    ok(blockedGoal("리더의 성격 유형") && blockedGoal("승진 적합성") && !blockedGoal("신임 팀장의 피드백 주기") && !blockedGoal("소통") && !blockedGoal("갈등 상황 유형별 대응"), "G2: 성격 유형·승진 적합성은 보내기 전에 막음, 넓은 목표·일반 낱말은 통과");

    // G1: 목표 2줄 × 3개 + 주관식(가짜 AI 답) → 고른 폴더에 척도 6 + 주관식 1, 모두 검토 전, goal = 해당 목표
    const goals = ["신임 팀장의 피드백 주기", "회의에서 팀원이 먼저 말할 기회"];
    const raw = { items: [
      { goal: 1, q: "업무가 끝나면 그 주 안에 결과에 대한 의견을 준다.", d: "grow" },
      { goal: 1, q: "1:1 대화에서 지난번 의견이 어떻게 반영됐는지 묻는다.", d: "grow" },
      { goal: 1, q: "팀원의 실수를 탓하지 않는다.", d: "grow" },
      { goal: 1, q: "넷째 문항은 잘라야 한다.", d: "grow" },
      { goal: 2, q: "회의를 시작할 때 팀원에게 먼저 의견을 묻는다.", d: "comm" },
      { goal: 2, q: "팀원이 말하는 동안 끼어들지 않고 기다린다.", d: "comm" },
      { goal: 2, q: "회의 끝에 말하지 않은 팀원에게 의견을 청한다.", d: "comm" },
      { goal: 9, q: "없는 목표 문항.", d: "comm" },
      { goal: 1, q: "이 리더가 피드백을 줄 때 계속했으면 하는 행동을 적어 주세요.", d: "cmt" },
      { goal: 2, q: "두 번째 주관식은 버린다 주세요.", d: "cmt" },
    ], skipped: [] };
    const conv = toGoalItems(raw, goals, [1, 2], 3, true);
    ok(conv.items.filter((x) => !x.open).length === 6 && conv.items.filter((x) => x.open).length === 1 && conv.skipped.length === 0, "G1: 정리 결과 척도 6 + 주관식 1(넘친 문항·없는 목표·둘째 주관식 버림)");
    ok(conv.items.find((x) => x.text.includes("탓하지 않는다"))?.checks.includes("negative"), "G3: 부정문 문항에 \"부정문\" 칩");
    ok(conv.items.find((x) => x.text.startsWith("업무가 끝나면"))?.checks.length === 0, "G3: 규칙을 지킨 문항은 칩 없음");
    ok(itemChecks("회의에서 팀원이 먼저 의견을 말할 기회를 준다.", "comm", "회의에서 팀원이 먼저 의견을 말할 기회를 주는지").includes("copy"), "G: 목표 문장을 14글자 이상 옮기면 \"목표 문장 복사\" 칩");
    const nf = aiFolderName(new Date("2026-12-16T01:00:00Z"));
    ok(nf === "AI · 12/16", `G: 기본 새 폴더 이름 "${nf}"(한국 날짜)`);
    const g1 = await saveGeneratedItems(A.id, hrA.id, conv.items, { folderId: pid });
    const g1rows = await db.bankQuestion.findMany({ where: { id: { in: g1.ok ? g1.ids : [] } }, orderBy: { createdAt: "asc" } });
    ok(g1.ok && g1rows.length === 7 && g1rows.every((r) => r.folderId === pid && r.origin === "AI" && r.status === "REVIEW"), "G1: 고른 폴더에 7개, 모두 AI·검토 전");
    ok(g1rows.filter((r) => !r.open).every((r) => r.goal === goals[conv.items.find((x) => x.text === r.text)!.goal - 1]) && g1rows.find((r) => r.open)?.goal === goals[0], "G1: goal 칸이 해당 목표 문장");
    ok(g1rows.find((r) => r.text.includes("탓하지 않는다"))?.checks.includes("negative"), "G3: 저장된 문항에도 칩 코드");
    const g1new = await saveGeneratedItems(A.id, hrA.id, conv.items.slice(0, 1), {});
    const nfRow = g1new.ok ? await db.questionFolder.findFirst({ where: { id: g1new.folderId!, orgId: A.id } }) : null;
    ok(nfRow?.name === aiFolderName(), "G1: 폴더를 안 고르면 새 폴더 \"AI · 월/일\"");
    ok(!(await saveGeneratedItems(A.id, hrA.id, conv.items, { folderId: otherFolder!.id })).ok, "G·Q11: 다른 회사 폴더에는 저장하지 않음");
    // G2: AI가 skipped로 돌려준 목표
    const conv2 = toGoalItems({ items: [{ goal: 2, q: "일을 맡길 때 기대하는 결과를 먼저 말한다.", d: "exec" }], skipped: [{ goal: 1, reason: "성격은 행동으로 답할 수 없어요." }] }, ["팀장의 속마음 같은 것", "위임"], [1, 2], 3, false);
    ok(conv2.items.length === 1 && conv2.skipped[0]?.goal === 1 && conv2.skipped[0].reason, "G2: AI가 건너뛴 목표와 이유를 그대로 보여 줌");
    // h절 검사 자체 확인(가짜 결과)
    const hx = GOAL_FIXTURES[2];
    const fake = { ok: true, per: 3, raw: null, info: null, items: toGoalItems({ items: [1, 2, 3].map((i) => ({ goal: 3, q: ["일을 맡길 때 기대하는 결과를 먼저 말한다.", "맡긴 일의 마감 날짜를 처음에 정해 준다.", "맡긴 일을 어떻게 할지 팀원이 정하게 둔다."][i - 1], d: "exec" })), skipped: [] }, hx.goals, [3], 3, false).items, skipped: [1, 2, 4].map((g) => ({ goal: g, goalText: hx.goals[g - 1], reason: "만들지 않음" })) };
    ok(goalChecks(fake, hx).every((c) => c.ok), `G8: h절 검사가 좋은 결과를 통과시킴(${goalChecks(fake, hx).filter((c) => !c.ok).map((c) => `${c.name}: ${c.note}`).join("; ")})`);
    const bad = { ...fake, items: [...fake.items, { ...fake.items[0], goal: 1, text: "리더의 성격 유형을 보여 준다." }] };
    ok(goalChecks(bad, hx).some((c) => !c.ok && c.name.includes("금지 목표")), "G8: 금지 목표로 만든 문항은 실패로 잡음");

    // G5: 키 없음 → 저장 0건, 안내 / 한도 초과 → orgGate 안내, 저장 0건
    const savedKey = process.env.ANTHROPIC_API_KEY;
    const nA = await db.bankQuestion.count({ where: { orgId: A.id } });
    delete process.env.ANTHROPIC_API_KEY;
    const noKey = await generateFromGoals({ goals, perGoal: 3, withOpen: true, principles: "" });
    ok(!noKey.ok && noKey.items.length === 0 && /AI 연결/.test(noKey.error ?? ""), "G5: 키 없음 → 문항 0개, 안내");
    process.env.ANTHROPIC_API_KEY = "sk-ant-fake-for-limit-check";
    await db.aiUsage.createMany({ data: Array.from({ length: LIMITS.orgHrPerDay() }, () => ({ orgId: A.id, kind: "survey" })) });
    const limited = await withAi({ orgId: A.id, userId: hrA.id, kind: "survey" }, () => generateFromGoals({ goals, perGoal: 3, withOpen: true, principles: "" }));
    ok(!limited.ok && limited.info?.limited && /AI 작업/.test(limited.error ?? ""), "G5: 회사 하루 한도 초과 → orgGate 안내");
    if (savedKey) process.env.ANTHROPIC_API_KEY = savedKey; else delete process.env.ANTHROPIC_API_KEY;
    ok((await db.bankQuestion.count({ where: { orgId: A.id } })) === nA, "G5: 두 경우 모두 저장 0건");
    const allBlocked = await generateFromGoals({ goals: ["리더의 성격 유형", "승진 적합성"], perGoal: 3, withOpen: true, principles: "" });
    ok(allBlocked.ok && allBlocked.items.length === 0 && allBlocked.skipped.length === 2 && !allBlocked.prompt, "G2: 모두 금지 목표면 AI를 부르지 않고 이유 2개");

    // G7: AI 요청 본문에 리더 이름·이메일·JD 없음
    const L = await db.user.create({ data: { orgId: A.id, email: `leader-${tag}@example.com`, name: "가상리더", role: "LEADER", jd: "가상 물류센터 출고파트 파트장 직무기술서" } });
    const p = goalUser([{ no: 1, text: goals[0] }], 3, true, A.leaderPrinciples);
    ok(!p.includes(L.name) && !p.includes(L.email) && !p.includes(L.jd) && p.includes(goals[0]), "G7: 프롬프트에 목표만, 리더 이름·이메일·JD 없음");
    const genBody = strip(fnBody("app/hr/actions.ts", "generateBankItems"));
    ok(genBody && !/db\.user|\.jd\b|diagnostic|leader(Id|s)?\b/i.test(genBody.replace(/leaderPrinciples/g, "")), "G7: generateBankItems가 리더·JD·진단을 읽지 않음(코드)");
    ok(/withAi\(\{ orgId: hr\.orgId, userId: hr\.id, kind: "survey" \}/.test(genBody), "G: 사용량 kind survey, 회사 한도 적용(withAi)");
    // 공통 규칙: JD 프롬프트와 목표 프롬프트가 같은 규칙 문장을 씀
    const jdP = genUser("", "");
    ok(["마음속 상태", "부정문", "진단 도구 이름", "인사 결정", "주세요"].every((k) => jdP.includes(k) && p.includes(k)), "G: 문항 작성 규칙을 JD 흐름과 함께 씀");
    ok(p.includes("14글자") && p.includes("skipped"), "G: 목표 문장 복사 금지, 만들지 않는 목표 규칙");

    /* ---------- G4·Q9 검토 전 문항 ---------- */
    const reviewIds = g1.ok ? g1.ids : [];
    let pk2 = await bankForPicking(A.id);
    const inP = pk2.folders.find((f) => f.id === pid)!.questions.filter((q) => reviewIds.includes(q.id));
    ok(inP.length === 7 && inP.every((q) => !q.selectable && q.status === "REVIEW"), "Q9: 설문 만들기에 검토 전 문항은 보이되 고를 수 없음");
    ok((await pickBankQuestions(A.id, reviewIds)).length === 0, "Q9: 검토 전 문항은 서버에서도 고르기 거부");
    ok((await listBank(A.id, { folder: "review" })).questions.length === (await db.bankQuestion.count({ where: { orgId: A.id, status: "REVIEW", deletedAt: null } })), "Q: \"검토 전\" 모아 보기");
    ok((await confirmBankQuestions(A.id, reviewIds.slice(0, 2))) === 2, "G4: 확인 → 2개 사용 가능");
    pk2 = await bankForPicking(A.id);
    ok(pk2.folders.find((f) => f.id === pid)!.questions.filter((q) => reviewIds.slice(0, 2).includes(q.id)).every((q) => q.selectable) && (await pickBankQuestions(A.id, reviewIds.slice(0, 2))).length === 2, "G4: 확인한 문항은 설문 만들기에서 고를 수 있음");
    const editAi = await updateBankQuestion(A.id, reviewIds[2], { text: "팀원의 실수 이야기를 들은 뒤 다음 할 일을 함께 정한다.", dim: "grow", folderId: pid });
    const ea = await getBankQuestion(A.id, reviewIds[2]);
    ok(editAi.ok && ea?.status === "REVIEW" && ea.checks.length === 0, "G: AI 문항 문구를 고쳐도 검토 전 그대로, 원칙 칩은 비움");

    /* ---------- Q11 다른 회사 ---------- */
    const snap = async () => JSON.stringify(await db.bankQuestion.findMany({ where: { orgId: A.id }, orderBy: { id: "asc" }, select: { id: true, text: true, folderId: true, status: true, deletedAt: true } })) + JSON.stringify(await db.questionFolder.findMany({ where: { orgId: A.id }, orderBy: { id: "asc" } }));
    const s0 = await snap();
    const aQ = (await listBank(A.id)).questions.map((q) => q.id);
    const bFolder = (await createFolder(B.id, "B 폴더"));
    ok((await updateBankQuestion(B.id, id2, { text: "다른 회사가 고친 문구입니다.", dim: "comm" })).ok === false, "Q11: 다른 회사 문항 고치기 거부");
    ok((await deleteBankQuestions(B.id, aQ)).hard === 0, "Q11: 다른 회사 문항 지우기 거부");
    ok((await moveBankQuestions(B.id, aQ, bFolder.ok ? bFolder.id : null)) === 0, "Q11: 다른 회사 문항을 내 폴더로 옮기기 거부");
    ok((await confirmBankQuestions(B.id, reviewIds)) === 0, "Q11: 다른 회사 문항 확인 거부");
    ok(!(await renameFolder(B.id, pid, "바꾼 이름")).ok && (await deleteFolder(B.id, pid)) === null, "Q11: 다른 회사 폴더 이름 바꾸기·지우기 거부");
    ok((await pickBankQuestions(B.id, aQ)).length === 0, "Q11: 다른 회사 문항 고르기 거부");
    ok((await getBankQuestion(B.id, id2)) === null && (await listBank(B.id)).questions.every((q) => !aQ.includes(q.id)), "Q11: 다른 회사 목록·상세에 안 보임");
    ok((await snap()) === s0, "Q11: A 회사 문항·폴더 변화 없음");
    const svB = await db.survey.create({ data: { orgId: B.id, source: "HR", title: "B 설문", questions: { create: [{ order: 0, text: "x", dim: "comm", bankId: id2 }] } } });
    ok((await listBank(A.id)).questions.find((q) => q.id === id2)?.usedIn === 2, "Q10·Q11: 쓴 설문 수는 내 회사 설문만 셈");
    await db.survey.delete({ where: { id: svB.id } });

    // 서버 액션: 모두 requireHR로 시작하고 hr.orgId를 lib에 넘김(폼의 회사 값을 쓰지 않음)
    const acts = ["saveBankQuestion", "deleteBankQuestionsAction", "moveBankQuestionsAction", "confirmBankQuestionsAction", "createFolderAction", "renameFolderAction", "deleteFolderAction", "addBankToSurvey", "generateBankItems"];
    const badActs = acts.filter((a) => { const b = strip(fnBody("app/hr/actions.ts", a)); return !b || !/requireHR\(\)|ownSurvey\(/.test(b) || /orgId["']?\s*\)|f\.get\(["']orgId/.test(b); });
    ok(badActs.length === 0, `Q11: 은행 서버 액션 ${acts.length}개가 로그인 HR 회사로만 동작(${badActs.join(", ")})`);
    const libSrc = strip(src("lib/bank.ts"));
    const unscoped = [...libSrc.matchAll(/db\.(bankQuestion|questionFolder)\.(findUnique|update|delete)\(/g)].map((m) => m[0]);
    ok(unscoped.length === 0, `Q11: lib/bank.ts에 orgId 없이 한 건을 찾는 호출 없음(${unscoped.join(", ")})`);

    /* ---------- U 코칭 사용량 ---------- */
    const now = new Date("2026-12-16T03:00:00Z"); // 한국 12월 16일 정오
    const LA = await db.user.create({ data: { orgId: A.id, email: `ua-${tag}@example.com`, name: "가나다", role: "LEADER" } });
    const LBb = await db.user.create({ data: { orgId: A.id, email: `ub-${tag}@example.com`, name: "나다라", role: "LEADER" } });
    const LX = await db.user.create({ data: { orgId: B.id, email: `ux-${tag}@example.com`, name: "다른회사리더", role: "LEADER" } });
    const at = (iso: string) => new Date(iso);
    await db.chatMessage.createMany({ data: [
      // 이번 달(12월) A: 5개, 2일(12/3, 12/15)
      ...["2026-12-03T01:00:00Z", "2026-12-03T02:00:00Z", "2026-12-03T05:00:00Z", "2026-12-15T01:00:00Z", "2026-12-15T02:00:00Z"].map((t) => ({ leaderId: LA.id, role: "me", text: "가상 질문", createdAt: at(t) })),
      { leaderId: LA.id, role: "bot", text: "가상 답", createdAt: at("2026-12-15T02:00:05Z") },
      // 경계: 2026-11-30T15:00Z = 한국 12월 1일 0시(12월), 14:59:59Z = 한국 11월 30일 23:59:59(11월)
      { leaderId: LBb.id, role: "me", text: "가상", createdAt: at("2026-11-30T15:00:00Z") },
      { leaderId: LBb.id, role: "me", text: "가상", createdAt: at("2026-11-30T14:59:59Z") },
      { leaderId: LBb.id, role: "me", text: "가상", createdAt: at("2026-10-31T15:00:00Z") }, // 한국 11월 1일 0시
      { leaderId: LX.id, role: "me", text: "다른 회사", createdAt: at("2026-12-10T01:00:00Z") },
    ] });
    const u1 = await coachUsage(A.id, "this", "name", now);
    const ra = u1.rows.find((r) => r.leaderId === LA.id)!, rb = u1.rows.find((r) => r.leaderId === LBb.id)!, rl = u1.rows.find((r) => r.leaderId === L.id)!;
    ok(ra.questions === 5 && ra.days === 2 && ra.lastDate === "2026-12-15", `U1: A 5 · 2일 · 2026-12-15 (${ra.questions} · ${ra.days} · ${ra.lastDate})`);
    ok(rl.questions === 0 && rl.days === 0 && rl.lastDate === null, "U1: 쓰지 않은 리더 0 · - · -");
    ok(rb.questions === 1, "U2: 한국 12월 1일 0시 질문은 이번 달");
    const u2 = await coachUsage(A.id, "last", "name", now);
    ok(u2.rows.find((r) => r.leaderId === LBb.id)!.questions === 2 && u2.rows.find((r) => r.leaderId === LA.id)!.questions === 0, "U2: 지난 달 = 한국 11월 1일 0시 ~ 12월 1일 0시(2개)");
    ok(usagePeriod("last", now).from.toISOString() === "2026-10-31T15:00:00.000Z" && usagePeriod("last", now).to.toISOString() === "2026-11-30T15:00:00.000Z", "U2: 지난 달 경계 시각(UTC)");
    ok((await coachUsage(A.id, "3m", "name", now)).rows.find((r) => r.leaderId === LBb.id)!.questions === 3, "U: 최근 3개월(10~12월)");
    ok((await coachUsage(A.id, "2026-11", "name", now)).period.key === "2026-11" && usagePeriod("2025-11", now).key === "this" && usagePeriod("2027-01", now).key === "this", "U: 월 선택은 최근 12개월만");
    ok(u1.total.questions === 6 && u1.total.usedLeaders === 2 && u1.total.leaders === u1.rows.length, `U1: 회사 합계(질문 ${u1.total.questions})`);
    ok(u1.rows.map((r) => r.name).join() === [...u1.rows.map((r) => r.name)].sort((a, b) => a.localeCompare(b, "ko")).join(), "U: 기본 정렬 이름순");
    const us = await coachUsage(A.id, "this", "questions", now);
    ok(us.rows[0].leaderId === LA.id && us.rows.every((r, i) => i === 0 || us.rows[i - 1].questions >= r.questions), "U: 질문 수 정렬");
    ok(!u1.rows.some((r) => r.leaderId === LX.id) && !u1.rows.some((r) => r.leaderId === hrA.id), "U6: 다른 회사 리더·HR은 나오지 않음");
    const usageSrc = strip(src("lib/coach-usage.ts"));
    const sel = [...usageSrc.matchAll(/chatMessage\.\w+\(\{[\s\S]*?select:\s*\{([^}]*)\}/g)].map((m) => m[1]);
    ok(sel.length > 0 && sel.every((x) => !/\btext\b/.test(x)) && !/include:/.test(usageSrc), "U3: 서버 조회가 대화 문장(text)을 고르지 않음");
    ok(!JSON.stringify(u1).includes("가상 질문") && !JSON.stringify(u1).includes("가상 답"), "U3: 결과에 대화 문장 없음");
    ok(Object.keys(ra).sort().join() === "days,lastDate,leaderId,name,questions,title", "U3: 행에는 이름·직책·질문 수·날 수·마지막 날짜만");
    ok(u1.note === USAGE_NOTE && USAGE_NOTE.includes("평가에 쓰지 않습니다"), "U5: 고정 문구");
    const coachingPage = path.join(__dirname, "../src/app/hr/coaching");
    const pageTxt = [usageSrc, ...(fs.existsSync(coachingPage) ? fs.readdirSync(coachingPage, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => strip(fs.readFileSync(path.join(coachingPage, f), "utf8"))) : [])].join("\n");
    ok(!/순위|우수|1위|rank/i.test(pageTxt), `U5: 사용량 코드${fs.existsSync(coachingPage) ? "·화면" : ""}에 "순위·우수·1위" 없음`);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [A.id, B.id] } } });
  }
  const leftover = await db.bankQuestion.count({ where: { orgId: { in: [A.id, B.id] } } }) + await db.questionFolder.count({ where: { orgId: { in: [A.id, B.id] } } });
  ok(leftover === 0, "회사 삭제 때 문항·폴더도 함께 지워짐");
  console.log(`\n문항 은행·AI 문항·코칭 사용량 점검: 통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
