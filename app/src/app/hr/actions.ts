"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Source } from "@prisma/client";
import { db } from "@/lib/db";
import { endSession, requireHR, token } from "@/lib/auth";
import { anonLine, appUrl, queueMail } from "@/lib/mail";
import { aiMapping, guessMapping, parseFile, scaleOf, type Mapping, type Row } from "@/lib/importer";
import { BANK, closeAndAggregate, generateQuestions } from "@/lib/survey";
import { DIMS, isDim } from "@/lib/dims";
import { summarizeFile, summaryFromScores } from "@/lib/diagnostics";
import { withAi } from "@/lib/ai-limits";
import { lastAiResult } from "@/lib/ai";
import { addScore, confirmStructured, createEmptyStructured, deleteScore, resolveScore, updateScore, writeInhouse360FromLeaderScores, type ScoreInput } from "@/lib/diag-scores";
import { purgeDiagnosticFiles } from "@/lib/diag-files";
import { MVP_INSTRUMENTS } from "@/lib/instruments";
import { notifyLeaderPulseStart, pulseMin, sendDuePulses, sendPulseRound } from "@/lib/pulse";
import { deleteLeader, deleteOrganization, setContractEnded } from "@/lib/erase";
import { ORG_PURGE_AFTER_CONTRACT_END_DAYS } from "@/lib/retention";
import { aiReady } from "@/lib/ai";
import { inviteToken } from "@/lib/invite";
import { confirmBankQuestions, createBankQuestion, createFolder, deleteBankQuestions, deleteFolder, bankDeletePreview, moveBankQuestions, pickBankQuestions, renameFolder, saveGeneratedItems, updateBankQuestion, type BankFieldErrors } from "@/lib/bank";
import { clampPer, generateFromGoals, parseGoals, type GoalSkip } from "@/lib/bank-gen";

const s = (f: FormData, k: string, max = 5000) => String(f.get(k) ?? "").trim().slice(0, max);
const go = (path: string, msg?: string, err?: boolean) => redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}${err ? "e" : "m"}=${encodeURIComponent(msg)}` : path);
const inviteExp = () => new Date(Date.now() + 14 * 864e5); // 초대 링크 14일
const emails = (t: string) => [...new Set(t.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))];

/* ---------- 리더 ---------- */
export async function addLeader(f: FormData) {
  const hr = await requireHR();
  const name = s(f, "name"), email = s(f, "email").toLowerCase(), title = s(f, "title"), jd = s(f, "jd"), employeeNo = s(f, "empno") || null;
  if (!name || !email) go("/hr/leaders", "이름과 이메일을 넣어 주세요.", true);
  if (await db.user.findUnique({ where: { email } })) go("/hr/leaders", "이미 등록된 이메일입니다.", true);
  const t = inviteToken();
  const nu = await db.user.create({ data: { orgId: hr.orgId, name, email, title, jd, employeeNo, role: "LEADER", inviteToken: t, inviteExpires: inviteExp() } });
  await queueMail(hr.orgId, email, `[${hr.org.name}] 리더 코칭 서비스 초대`, `${name}님, ${hr.org.name} HR에서 리더 코칭 서비스에 초대했습니다. 아래 링크에서 비밀번호를 정하고 시작해 주세요.`, `${appUrl()}/invite/${t}`, { leaderId: nu.id });
  go("/hr/leaders", `${name}님을 초대했습니다.`);
}

export async function updateLeader(f: FormData) {
  const hr = await requireHR();
  const id = s(f, "id");
  await db.user.updateMany({ where: { id, orgId: hr.orgId, role: "LEADER" }, data: { name: s(f, "name"), title: s(f, "title"), jd: s(f, "jd"), employeeNo: s(f, "empno") || null } });
  go(`/hr/leaders/${id}`, "저장했습니다.");
}

export async function resendInvite(f: FormData) {
  const hr = await requireHR();
  const u = await db.user.findFirst({ where: { id: s(f, "id"), orgId: hr.orgId } });
  if (!u) return;
  // 이미 비밀번호를 정한 사람에게 초대 링크를 다시 만들면 HR이 계정을 가로챌 수 있으므로 막는다.
  if (u.passwordHash) go(`/hr/leaders/${u.id}`, "이미 사용 중인 계정입니다. 비밀번호를 잊었다면 본인이 로그인 화면에서 재설정할 수 있습니다.", true);
  const t = inviteToken();
  await db.user.update({ where: { id: u.id }, data: { inviteToken: t, inviteExpires: inviteExp() } });
  await queueMail(hr.orgId, u.email, `[${hr.org.name}] 리더 코칭 서비스 초대`, `${u.name}님, 아래 링크에서 비밀번호를 정하고 시작해 주세요.`, `${appUrl()}/invite/${t}`, { leaderId: u.id });
  go(`/hr/leaders/${u.id}`, "초대 메일을 다시 보냈습니다.");
}

export async function addHrAdmin(f: FormData) {
  const hr = await requireHR();
  const name = s(f, "name"), email = s(f, "email").toLowerCase();
  if (!name || !email) go("/hr/settings", "이름과 이메일을 넣어 주세요.", true);
  if (await db.user.findUnique({ where: { email } })) go("/hr/settings", "이미 등록된 이메일입니다.", true);
  const t = inviteToken();
  await db.user.create({ data: { orgId: hr.orgId, name, email, role: "HR", title: "HR 관리자", inviteToken: t, inviteExpires: inviteExp() } });
  await queueMail(hr.orgId, email, `[${hr.org.name}] HR 관리자 초대`, `${name}님, 리더 코칭 서비스의 HR 관리자로 초대되었습니다.`, `${appUrl()}/invite/${t}`);
  go("/hr/settings", `${name}님을 HR 관리자로 초대했습니다.`);
}

export async function saveSettings(f: FormData) {
  const hr = await requireHR();
  const minRaters = Math.max(3, Math.min(10, Number(s(f, "minRaters")) || 3));
  const chatLogging = s(f, "chatLogging") === "on";
  await db.organization.update({ where: { id: hr.orgId }, data: {
    leaderPrinciples: s(f, "principles"), chatLogging, useJd: s(f, "useJd") === "on", minRaters,
  } });
  // 대화 기록 정책이 바뀌면 리더가 동의한 조건이 달라지므로 이 회사 리더 모두에게 다시 동의를 받는다.
  if (chatLogging !== hr.org.chatLogging) {
    await db.user.updateMany({ where: { orgId: hr.orgId, role: "LEADER" }, data: { consentVersion: 0 } });
    go("/hr/settings", "저장했습니다. 대화 기록 정책이 바뀌어 리더들이 다음 접속 때 다시 동의합니다.");
  }
  go("/hr/settings", "저장했습니다.");
}

/* ---------- 1. 진단 결과 불러오기 ---------- */
export async function uploadImport(f: FormData) {
  const hr = await requireHR();
  const file = f.get("file") as File | null;
  if (!file || !file.size) go("/hr/import", "파일을 골라 주세요.", true);
  if (file!.size > 5 * 1024 * 1024) go("/hr/import", "파일이 너무 큽니다(5MB까지).", true);
  if (!/\.(csv|xlsx)$/i.test(file!.name)) go("/hr/import", "엑셀(.xlsx)이나 CSV 파일을 올려 주세요. PDF는 곧 지원합니다.", true);
  let rows: Row[] = [];
  try { rows = await parseFile(file!.name, await file!.arrayBuffer()); } catch { go("/hr/import", "파일을 읽지 못했습니다. 첫 줄에 열 이름이 있는지 확인해 주세요.", true); }
  if (!rows.length) go("/hr/import", "파일에 데이터가 없습니다.", true);
  const cols = Object.keys(rows[0]);
  const mapping = (await withAi({ orgId: hr.orgId, userId: hr.id, kind: "mapping" }, () => aiMapping(cols, rows))) ?? guessMapping(cols, rows);
  const b = await db.importBatch.create({ data: { orgId: hr.orgId, fileName: file!.name, title: s(f, "title") || file!.name.replace(/\.\w+$/, ""), mapping: cols.map((c) => [c, mapping[c]]), rows } });
  go(`/hr/import/${b.id}`);
}

export async function applyImport(f: FormData) {
  const hr = await requireHR();
  const b = await db.importBatch.findFirst({ where: { id: s(f, "id"), orgId: hr.orgId } });
  if (!b) return;
  const rows = (Array.isArray(b.rows) ? b.rows : []) as Row[];
  // 원본 행은 반영 즉시(또는 보관 기한이 지나면) 비운다(lib/retention.ts). 비운 뒤 다시 반영하면 점수가 지워지므로 막는다.
  if (b.rowsClearedAt || !rows.length) go(`/hr/import/${b.id}`, "원본 행은 반영한 뒤 지웠습니다. 바꾸려면 파일을 다시 올려 주세요.", true);
  const cols = (b.mapping as [string, string][]).map(([c]) => c);
  const mapping: Mapping = Object.fromEntries(cols.map((c) => [c, s(f, `col:${c}`) || "skip"]));
  const key = Object.entries(mapping).find(([, v]) => v === "email") ?? Object.entries(mapping).find(([, v]) => v === "empno");
  if (!key) go(`/hr/import/${b.id}`, "리더를 찾을 열(이메일 또는 사번)을 하나 정해 주세요.", true);
  const scoreCols = Object.entries(mapping).filter(([, v]) => v.includes(":"));
  if (!scoreCols.length) go(`/hr/import/${b.id}`, "점수 열을 하나 이상 영역에 맞춰 주세요.", true);
  const k = scaleOf(rows, mapping);
  const leaders = await db.user.findMany({ where: { orgId: hr.orgId, role: "LEADER" } });
  let matched = 0, noScore = 0; const missed: string[] = [];
  await db.leaderScore.deleteMany({ where: { orgId: hr.orgId, refId: b.id } });
  await db.leaderComment.deleteMany({ where: { orgId: hr.orgId, refId: b.id } });
  for (const r of rows) {
    const v = (r[key![0]] || "").trim().toLowerCase();
    const L = leaders.find((l) => (key![1] === "email" ? l.email === v : (l.employeeNo || "").toLowerCase() === v));
    if (!L) { missed.push(v || "(빈 값)"); continue; }
    matched++;
    const byDim: Record<string, { self: number[]; others: number[] }> = {};
    for (const [c, role] of scoreCols) {
      const [dim, kind] = role.split(":");
      const n = Number(r[c]);
      if (!isDim(dim) || isNaN(n) || r[c] === "") continue;
      (byDim[dim] ??= { self: [], others: [] })[kind === "self" ? "self" : "others"].push(Math.round(n * k * 10) / 10);
    }
    const mean = (a: number[]) => (a.length ? Math.round((a.reduce((p, c) => p + c, 0) / a.length) * 10) / 10 : null);
    for (const [dim, x] of Object.entries(byDim)) {
      await db.leaderScore.create({ data: { orgId: hr.orgId, leaderId: L.id, source: "OWN", refId: b.id, label: b.title, dim, self: mean(x.self), others: mean(x.others) } });
    }
    const cm = Object.entries(mapping).filter(([c, role]) => role === "cmt" && r[c]).map(([c]) => r[c]);
    for (const text of cm) await db.leaderComment.create({ data: { orgId: hr.orgId, leaderId: L.id, source: "OWN", refId: b.id, text } });
    // 점수 칸이 모두 비어 있으면 빈 진단을 만들지 않는다(확정된 빈 진단이 리더 화면에 보이는 문제).
    if (!Object.keys(byDim).length) { noScore++; continue; }
    const sm = summaryFromScores(Object.entries(byDim).map(([dim, x]) => ({ label: DIMS[dim as keyof typeof DIMS], self: mean(x.self), others: mean(x.others) })));
    await db.diagnostic.deleteMany({ where: { leaderId: L.id, refId: b.id } });
    const dg = await db.diagnostic.create({ data: { orgId: hr.orgId, leaderId: L.id, name: b.title, takenOn: b.createdAt.toISOString().slice(0, 7), kind: "BULK", refId: b.id, fileName: b.fileName, ...sm, status: "CONFIRMED", confirmedAt: new Date() } });
    await writeInhouse360FromLeaderScores(hr.orgId, dg.id); // 구조화 점수 줄(사내 360)
  }
  await db.importBatch.update({ where: { id: b.id }, data: { mapping: cols.map((c) => [c, mapping[c]]), status: "APPLIED", rows: [], rowsClearedAt: new Date() } });
  revalidatePath("/hr");
  go(`/hr/import/${b.id}`, `${matched - noScore}명에게 반영했습니다.${noScore ? ` 점수 칸이 비어 있는 리더 ${noScore}명은 건너뛰었습니다.` : ""}${missed.length ? ` 찾지 못한 리더 ${missed.length}명: ${missed.slice(0, 5).join(", ")}${missed.length > 5 ? " 외" : ""}` : ""}`);
}

/* ---------- 1-1. 결과지 하나 올리기(어떤 진단이든) ---------- */
const lines = (t: string) => t.split("\n").map((x) => x.replace(/^[-•·\s]+/, "").trim()).filter(Boolean).slice(0, 6);

export async function uploadDiagnostic(f: FormData) {
  const hr = await requireHR();
  const back = s(f, "back") || "/hr/import";
  const L = await db.user.findFirst({ where: { id: s(f, "leader"), orgId: hr.orgId, role: "LEADER" } });
  if (!L) go(back, "리더를 골라 주세요.", true);
  const name = s(f, "name", 80);
  const file = f.get("file") as File | null;
  const hasFile = !!file && file.size > 0;
  if (!hasFile && !name) go(back, "진단 이름을 적거나 결과지 파일을 올려 주세요.", true);
  if (hasFile && file!.size > 10 * 1024 * 1024) go(back, "파일이 너무 큽니다(10MB까지).", true);
  if (hasFile && !/\.(pdf|xlsx|csv|txt)$/i.test(file!.name)) go(back, "PDF, 엑셀(.xlsx), CSV, 텍스트(.txt) 파일을 올려 주세요.", true);
  let sm = null;
  const buf = hasFile ? await file!.arrayBuffer() : null;
  if (buf) { try { sm = await withAi({ orgId: hr.orgId, userId: hr.id, kind: "summary" }, () => summarizeFile(file!.name, buf, name)); } catch { sm = null; } }
  const limitNote = !sm && lastAiResult()?.limited ? ` (${lastAiResult()!.error})` : "";
  const d = await db.diagnostic.create({ data: {
    // 지금 업로드는 줄글 요약 흐름(구조화 추출은 lib/extract.ts 구현 뒤 바꾼다)이라 "구조화 전 진단"으로 둔다.
    orgId: hr.orgId, leaderId: L!.id, kind: "FILE", legacy: true, fileName: hasFile ? file!.name : "",
    name: name || sm?.name || file!.name.replace(/\.\w+$/, ""), takenOn: s(f, "takenOn", 20) || sm?.takenOn || "",
    strengths: sm?.strengths ?? [], devAreas: sm?.devAreas ?? [], risks: sm?.risks ?? [], detail: sm?.detail ?? "",
  } });
  go(`/hr/diagnostics/${d.id}`, hasFile ? (sm ? "AI가 요약했습니다. 결과지와 맞는지 확인해 주세요." : "AI 요약을 만들지 못했습니다. 결과지를 보고 직접 적어 주세요." + limitNote) : "결과지 내용을 적어 주세요.", hasFile && !sm);
}

export async function saveDiagnostic(f: FormData) { await writeDiagnostic(f, false); }
export async function confirmDiagnostic(f: FormData) { await writeDiagnostic(f, true); }
async function writeDiagnostic(f: FormData, confirm: boolean) {
  const hr = await requireHR();
  const d = await db.diagnostic.findFirst({ where: { id: s(f, "id"), orgId: hr.orgId } });
  if (!d) return;
  // 구조화 진단은 줄글 칸이 없다. 확정은 점수 줄 규칙(confirmStructuredDiagnostic)으로만 한다.
  if (d.instrument && !d.legacy) {
    await db.diagnostic.update({ where: { id: d.id }, data: { name: s(f, "name", 80) || d.name, takenOn: s(f, "takenOn", 20) } });
    if (confirm) return confirmStructuredDiagnostic(f);
    go(`/hr/diagnostics/${d.id}`, "저장했습니다.");
  }
  const data = { name: s(f, "name", 80) || d.name, takenOn: s(f, "takenOn", 20), strengths: lines(s(f, "strengths")), devAreas: lines(s(f, "devAreas")), risks: lines(s(f, "risks")), detail: s(f, "detail", 1500) };
  if (confirm && !data.strengths.length && !data.devAreas.length) go(`/hr/diagnostics/${d.id}`, "강점이나 개발 영역을 하나 이상 적어 주세요.", true);
  await db.diagnostic.update({ where: { id: d.id }, data: { ...data, ...(confirm ? { status: "CONFIRMED", confirmedAt: new Date() } : {}) } });
  revalidatePath("/hr");
  go(`/hr/diagnostics/${d.id}`, confirm ? "확인했습니다. 이제 리더 앱에 보입니다." : "저장했습니다.");
}

export async function deleteDiagnostic(f: FormData) {
  const hr = await requireHR();
  const d = await db.diagnostic.findFirst({ where: { id: s(f, "id"), orgId: hr.orgId } });
  if (!d) return;
  await db.diagnostic.delete({ where: { id: d.id } });
  if (d.fileId) await purgeDiagnosticFiles({ orgId: hr.orgId, fileId: d.fileId }); // 원본 결과지도 지운다
  go(`/hr/leaders/${d.leaderId}`, "진단을 지웠습니다.");
}

/* ---------- 1-2. 구조화 진단(척도별 점수 줄) HR 확인 ----------
   폼 필드: id(진단), score(점수 줄), scaleLabel, scaleKey, parentScaleKey, scoreType, value, valueText, min, max,
   raterGroup, raterCount, bandPrinted, page, locator, note, acceptMissing("1"), hide(주목 항목 키, 여러 개), instrument */
const optNum = (f: FormData, k: string) => { const v = s(f, k, 30); if (!v) return null; const n = Number(v.replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
function scoreFromForm(f: FormData): Partial<ScoreInput> {
  const x: Partial<ScoreInput> = {};
  for (const k of ["scaleLabel", "scaleKey", "parentScaleKey", "scoreType", "valueText", "raterGroup", "bandPrinted", "note", "dim"] as const) if (f.has(k)) (x as Record<string, unknown>)[k] = s(f, k, 80) || null;
  for (const k of ["value", "min", "max", "raterCount"] as const) if (f.has(k)) x[k] = optNum(f, k);
  if (f.has("page") || f.has("locator")) x.evidence = { page: optNum(f, "page"), locator: s(f, "locator", 60) || null, readFrom: "printed_number" };
  return x;
}
const diagPath = (f: FormData) => `/hr/diagnostics/${encodeURIComponent(s(f, "id", 40))}`;
const badNum = (x: Partial<ScoreInput>) => [x.value, x.min, x.max, x.raterCount].some((v) => typeof v === "number" && Number.isNaN(v));

export async function saveScoreRow(f: FormData) {
  const hr = await requireHR();
  const x = scoreFromForm(f);
  if (badNum(x)) go(diagPath(f), "숫자를 확인해 주세요.", true);
  const r = await updateScore(hr.orgId, s(f, "score", 40), x);
  revalidatePath("/hr");
  go(diagPath(f), r.ok ? "고쳤습니다." : r.error, !r.ok);
}

export async function addScoreRow(f: FormData) {
  const hr = await requireHR();
  const x = scoreFromForm(f);
  if (badNum(x)) go(diagPath(f), "숫자를 확인해 주세요.", true);
  const r = await addScore(hr.orgId, s(f, "id", 40), { scaleLabel: "", scoreType: "", ...x } as ScoreInput);
  revalidatePath("/hr");
  go(diagPath(f), r.ok ? "줄을 추가했습니다." : r.error, !r.ok);
}

export async function deleteScoreRow(f: FormData) {
  const hr = await requireHR();
  const r = await deleteScore(hr.orgId, s(f, "score", 40));
  revalidatePath("/hr");
  go(diagPath(f), r.ok ? "줄을 지웠습니다." : r.error, !r.ok);
}

export async function resolveScoreRow(f: FormData) {
  const hr = await requireHR();
  const r = await resolveScore(hr.orgId, s(f, "score", 40), s(f, "resolved") !== "0");
  revalidatePath("/hr");
  go(diagPath(f), r.ok ? "확인함으로 표시했습니다." : r.error, !r.ok);
}

// 확정: 신뢰도 낮음 미해결·범위 밖·빠진 척도(한 번 확인 전)가 있으면 서버에서 막는다.
export async function confirmStructuredDiagnostic(f: FormData) {
  const hr = await requireHR();
  const r = await confirmStructured(hr.orgId, s(f, "id", 40), { acceptMissing: s(f, "acceptMissing") === "1", hiddenSignals: f.getAll("hide").map(String) });
  revalidatePath("/hr");
  go(diagPath(f), r.ok ? "확인했습니다. 이제 리더 앱에 보입니다." : r.error, !r.ok);
}

// AI 없이 진단 종류만 골라 빈 표로 시작(E5). replaces: 다시 올려 대신할 이전 방식 진단 id.
export async function startStructuredDiagnostic(f: FormData) {
  const hr = await requireHR();
  const back = s(f, "back") || "/hr/import";
  const key = s(f, "instrument", 40);
  if (!MVP_INSTRUMENTS.includes(key)) go(back, "진단 종류를 골라 주세요.", true);
  const L = await db.user.findFirst({ where: { id: s(f, "leader", 40), orgId: hr.orgId, role: "LEADER" }, select: { id: true } });
  if (!L) go(back, "리더를 골라 주세요.", true);
  const id = await createEmptyStructured(hr.orgId, L!.id, key, { name: s(f, "name", 80), takenOn: s(f, "takenOn", 20), replacesId: s(f, "replaces", 40) || null });
  go(`/hr/diagnostics/${id}`, "결과지를 보고 척도 값을 넣어 주세요.");
}

export async function answerInquiry(f: FormData) {
  const hr = await requireHR();
  const q = await db.inquiry.findFirst({ where: { id: s(f, "id"), orgId: hr.orgId }, include: { leader: true } });
  const a = s(f, "answer", 2000);
  if (!q || !a) go("/hr", "답을 적어 주세요.", true);
  await db.inquiry.update({ where: { id: q!.id }, data: { answer: a, answeredAt: new Date() } });
  await queueMail(hr.orgId, q!.leader.email, `[${hr.org.name}] 진단 문의에 HR이 답했습니다`, `${q!.leader.name}님, 보내 주신 진단 문의에 HR이 답했습니다. 앱 홈에서 확인해 주세요.`, `${appUrl()}/me`, { leaderId: q!.leader.id });
  go("/hr", "답을 보냈습니다.");
}

/* ---------- 2·3. 설문 ---------- */
export async function createSurvey(f: FormData) {
  const hr = await requireHR();
  const source = (s(f, "source") === "AI" ? "AI" : "HR") as Source;
  const leaderIds = f.getAll("leader").map(String);
  let qs: { text: string; dim: string; open?: boolean; bankId?: string }[] = BANK.slice(0, 5).concat(BANK[BANK.length - 1]);
  let title = s(f, "title");
  let note = "";
  if (source === "AI") {
    const L = leaderIds.length ? await db.user.findFirst({ where: { id: leaderIds[0], orgId: hr.orgId } }) : null;
    const jd = s(f, "jd") || L?.jd || "";
    const r = await withAi({ orgId: hr.orgId, userId: hr.id, kind: "survey" }, () => generateQuestions(jd, hr.org.leaderPrinciples));
    qs = r.qs;
    note = r.ai ? "AI가 문항을 만들었습니다. 읽고 고쳐 주세요." : r.info?.limited ? `${r.info.error} 기본 문항으로 시작했습니다.` : "AI 연결이 설정되지 않아 기본 문항으로 시작했습니다. 고쳐서 쓰세요.";
    title ||= `${L?.title || "리더"} 맞춤 문항`;
  } else {
    // 문항 은행에서 고른 문항(bankq = BankQuestion.id, Q8). 이 회사·사용 가능·지우지 않은 문항만, 폴더 순으로 복사한다.
    const bankIds = f.getAll("bankq").map(String);
    const fromBank = bankIds.length ? await pickBankQuestions(hr.orgId, bankIds) : [];
    if (bankIds.length && !fromBank.length) go("/hr/surveys/new", "고를 수 있는 문항이 없습니다. 검토 전 문항은 문항 은행에서 확인한 뒤 고를 수 있습니다.", true);
    const picked = f.getAll("bank").map(Number).filter((i) => BANK[i]);
    if (fromBank.length) qs = fromBank;
    else if (picked.length) qs = picked.map((i) => BANK[i]);
    title ||= `${hr.org.name} 리더십 설문`;
  }
  const sv = await db.survey.create({ data: {
    orgId: hr.orgId, source, title,
    questions: { create: qs.map((q, i) => ({ order: i, text: q.text, dim: q.dim, open: !!q.open || q.dim === "cmt", bankId: q.bankId ?? null })) },
  } });
  const valid = await db.user.findMany({ where: { id: { in: leaderIds }, orgId: hr.orgId, role: "LEADER" } });
  for (const L of valid) await db.surveyTarget.create({ data: { surveyId: sv.id, leaderId: L.id } });
  go(`/hr/surveys/${sv.id}`, note || undefined);
}

async function ownSurvey(id: string) {
  const hr = await requireHR();
  const sv = await db.survey.findFirst({ where: { id, orgId: hr.orgId } });
  if (!sv) redirect("/hr/surveys");
  return { hr, sv: sv! };
}

export async function saveQuestions(f: FormData) {
  const { sv } = await ownSurvey(s(f, "id"));
  if (sv.status !== "DRAFT") go(`/hr/surveys/${sv.id}`, "배포한 설문은 문항을 바꿀 수 없습니다.", true);
  const qs = await db.question.findMany({ where: { surveyId: sv.id } });
  for (const q of qs) {
    if (s(f, `del:${q.id}`) === "on") { await db.question.delete({ where: { id: q.id } }); continue; }
    const dim = s(f, `dim:${q.id}`) || q.dim;
    await db.question.update({ where: { id: q.id }, data: { text: s(f, `q:${q.id}`) || q.text, dim, open: dim === "cmt" } });
  }
  const nt = s(f, "newq");
  if (nt) { const dim = s(f, "newdim") || "grow"; await db.question.create({ data: { surveyId: sv.id, order: qs.length, text: nt, dim, open: dim === "cmt" } }); }
  await db.survey.update({ where: { id: sv.id }, data: { title: s(f, "title") || sv.title } });
  go(`/hr/surveys/${sv.id}`, "문항을 저장했습니다.");
}

export async function saveTargets(f: FormData) {
  const { hr, sv } = await ownSurvey(s(f, "id"));
  const ids = f.getAll("leader").map(String);
  const valid = await db.user.findMany({ where: { id: { in: ids }, orgId: hr.orgId, role: "LEADER" } });
  const cur = await db.surveyTarget.findMany({ where: { surveyId: sv.id } });
  if (sv.status === "DRAFT") await db.surveyTarget.deleteMany({ where: { surveyId: sv.id, leaderId: { notIn: valid.map((v) => v.id) } } });
  for (const L of valid) if (!cur.some((c) => c.leaderId === L.id)) await db.surveyTarget.create({ data: { surveyId: sv.id, leaderId: L.id } });
  // 팀원 이메일
  const targets = await db.surveyTarget.findMany({ where: { surveyId: sv.id }, include: { raters: true, leader: true } });
  for (const t of targets) {
    const list = emails(s(f, `raters:${t.id}`)).filter((e) => e !== t.leader.email);
    for (const e of list) if (!t.raters.some((r) => r.email === e)) {
      const r = await db.rater.create({ data: { targetId: t.id, email: e, token: token() } });
      if (sv.status === "LIVE") await mailRater(hr.orgId, hr.org.name, t.leader, r.email, r.token);
    }
  }
  const due = s(f, "due");
  if (due) await db.survey.update({ where: { id: sv.id }, data: { dueAt: new Date(due + "T23:59:00+09:00") } });
  go(`/hr/surveys/${sv.id}`, "저장했습니다.");
}

async function mailRater(orgId: string, orgName: string, leader: { id: string; name: string }, to: string, t: string) {
  await queueMail(orgId, to, `[${orgName}] ${leader.name}님 리더십 설문 (약 3분)`,
    `${leader.name}님의 리더십 성장을 돕기 위한 설문입니다. 답변은 ${"3명 이상"} 모였을 때만 합쳐서 보여 줍니다. ${anonLine()} 결과는 육성에만 쓰고 평가에 쓰지 않습니다.`,
    `${appUrl()}/r/${t}`, { leaderId: leader.id, team: true });
}

export async function launchSurvey(f: FormData) {
  const { hr, sv } = await ownSurvey(s(f, "id"));
  const full = await db.survey.findUniqueOrThrow({ where: { id: sv.id }, include: { questions: true, targets: { include: { raters: true, leader: true } } } });
  if (full.questions.filter((q) => !q.open).length < 3) go(`/hr/surveys/${sv.id}`, "5점 척도 문항이 3개 이상 있어야 합니다.", true);
  if (!full.targets.length) go(`/hr/surveys/${sv.id}`, "받는 리더를 한 명 이상 골라 주세요.", true);
  const short = full.targets.filter((t) => t.raters.length < hr.org.minRaters);
  if (short.length) go(`/hr/surveys/${sv.id}`, `팀원을 ${hr.org.minRaters}명 이상 넣어 주세요: ${short.map((t) => t.leader.name).join(", ")}`, true);
  if (sv.source === "AI" && s(f, "reviewed") !== "on") go(`/hr/surveys/${sv.id}`, "AI가 만든 문항을 확인했다고 체크해 주세요.", true);
  await db.survey.update({ where: { id: sv.id }, data: { status: "LIVE" } });
  for (const t of full.targets) {
    await queueMail(hr.orgId, t.leader.email, `[${hr.org.name}] 리더십 셀프 체크 요청`, `${t.leader.name}님, "${full.title}" 셀프 체크가 도착했습니다. 앱에 로그인해 답해 주세요.`, `${appUrl()}/me`, { leaderId: t.leaderId });
    for (const r of t.raters) await mailRater(hr.orgId, hr.org.name, t.leader, r.email, r.token);
  }
  go(`/hr/surveys/${sv.id}`, "배포했습니다. 리더와 팀원에게 메일이 나갔습니다.");
}

export async function remindSurvey(f: FormData) {
  const { hr, sv } = await ownSurvey(s(f, "id"));
  const ts = await db.surveyTarget.findMany({ where: { surveyId: sv.id }, include: { raters: true, leader: true } });
  let n = 0;
  for (const t of ts) for (const r of t.raters.filter((r) => !r.submittedAt && r.email)) { await mailRater(hr.orgId, hr.org.name, t.leader, r.email, r.token); n++; }
  go(`/hr/surveys/${sv.id}`, `아직 답하지 않은 ${n}명에게 다시 보냈습니다.`);
}

export async function closeSurvey(f: FormData) {
  const { hr, sv } = await ownSurvey(s(f, "id"));
  if (sv.status !== "LIVE") return;
  const r = await closeAndAggregate(sv.id);
  const ok = r.filter((x) => x.applied).length;
  go(`/hr/surveys/${sv.id}`, `마감했습니다. ${ok}명에게 결과가 반영되었습니다.${r.length - ok ? ` 팀원 응답이 ${hr.org.minRaters}명 미만인 ${r.length - ok}명은 익명 보호를 위해 반영하지 않았습니다.` : ""}`);
}

export async function deleteSurvey(f: FormData) {
  const { sv } = await ownSurvey(s(f, "id"));
  if (sv.status === "DRAFT") await db.survey.delete({ where: { id: sv.id } });
  go("/hr/surveys", "삭제했습니다.");
}

/* ---------- 팀 펄스 ---------- */
// 버튼마다 다른 동작은 formAction에 bind로 넘긴다(button value가 서버 액션에 실리지 않음).
export async function pulseAction(leaderId: string, mode: "save" | "start" | "stop" | "send", f: FormData) {
  const hr = await requireHR();
  const l = await db.user.findFirst({ where: { id: leaderId, orgId: hr.orgId, role: "LEADER" } });
  if (!l) go("/hr/pulse", "리더를 찾을 수 없습니다.", true);
  const min = pulseMin(hr.org.minRaters);
  if (mode !== "send" && mode !== "stop") {
    const list = emails(s(f, "emails")).filter((e) => e !== l!.email).slice(0, 50);
    if (mode === "start" && list.length < min) go("/hr/pulse", `${l!.name}: 팀원을 ${min}명 이상 넣어 주세요. 익명 보호를 위해 필요합니다.`, true);
    // pulseIdleAt: 진행 중이 아닌데 명단만 있는 동안의 시작 시각(팀원 이메일 보관 기간을 센다, lib/retention.ts)
    const on = mode === "start" || l!.pulseOn;
    await db.user.update({ where: { id: l!.id }, data: { pulseEmails: list, ...(mode === "start" ? { pulseOn: true } : {}), pulseIdleAt: on ? null : (l!.pulseIdleAt ?? new Date()) } });
    if (mode === "start") {
      if (!l!.pulseOn) await notifyLeaderPulseStart(hr.orgId, l!.id);
      const sent = await sendPulseRound(hr.orgId, l!.id);
      go("/hr/pulse", `${l!.name}님 팀 펄스를 시작했습니다. 1회차를 팀원 ${sent?.invites.length ?? 0}명에게 보냈습니다.`);
    }
    go("/hr/pulse", `${l!.name}님 팀원 이메일을 저장했습니다.`);
  }
  if (mode === "stop") {
    await db.user.update({ where: { id: l!.id }, data: { pulseOn: false, pulseIdleAt: l!.pulseOn ? new Date() : (l!.pulseIdleAt ?? new Date()) } });
    go("/hr/pulse", `${l!.name}님 팀 펄스를 멈췄습니다. 지금까지 결과는 그대로 남습니다.`);
  }
  const sent = await sendPulseRound(hr.orgId, l!.id);
  if (!sent) go("/hr/pulse", `${l!.name}: 팀 펄스를 시작하고 팀원을 ${min}명 이상 넣어야 보낼 수 있습니다.`, true);
  go("/hr/pulse", `${l!.name}님 ${sent!.no}회차를 팀원 ${sent!.invites.length}명에게 보냈습니다.`);
}

export async function sendDuePulseAll() {
  const hr = await requireHR();
  const n = await sendDuePulses(hr.orgId);
  go("/hr/pulse", n ? `보낼 차례인 리더 ${n}명의 팀 펄스를 보냈습니다.` : "보낼 차례인 리더가 없습니다.");
}

/* ---------- 삭제·계약 종료(처리 흐름표 7절 G1) ----------
   화면은 디자인 확인 뒤(frontend). 모든 액션은 requireHR 다음 회사(orgId)로 거르고, 되돌릴 수 없는 것은 확인 글자를 받는다. */
const actorOf = (hr: Awaited<ReturnType<typeof requireHR>>) => ({ id: hr.id, name: hr.name, role: hr.role, orgId: hr.orgId });

// 리더와 그 리더의 모든 데이터 삭제. 폼: id(리더), confirm(리더 이름을 그대로 입력)
export async function deleteLeaderAction(f: FormData) {
  const hr = await requireHR();
  const l = await db.user.findFirst({ where: { id: s(f, "id", 40), orgId: hr.orgId, role: "LEADER" }, select: { id: true, name: true } });
  if (!l) go("/hr/leaders", "리더를 찾을 수 없습니다.", true);
  if (s(f, "confirm", 100) !== l!.name) go(`/hr/leaders/${l!.id}`, `지우려면 리더 이름(${l!.name})을 그대로 적어 주세요.`, true);
  const r = await deleteLeader(hr.orgId, l!.id, actorOf(hr));
  if (!r) go("/hr/leaders", "리더를 지우지 못했습니다.", true);
  revalidatePath("/hr");
  go("/hr/leaders", `${l!.name}님과 모든 기록(진단, 코칭 대화, 성장 계획, 설문·팀 펄스 응답, 관련 메일)을 지웠습니다. 되돌릴 수 없습니다.`);
}

// 이용 계약 종료 기록. 이 시각부터 ORG_PURGE_AFTER_CONTRACT_END_DAYS가 지나면 하루 1번 작업이 회사 전체를 지운다. 폼: confirm(회사 이름)
export async function endContractAction(f: FormData) {
  const hr = await requireHR();
  if (s(f, "confirm", 200) !== hr.org.name) go("/hr/settings", `계약 종료를 기록하려면 회사 이름(${hr.org.name})을 그대로 적어 주세요.`, true);
  await setContractEnded(hr.orgId, true, actorOf(hr));
  go("/hr/settings", `계약 종료를 기록했습니다. ${ORG_PURGE_AFTER_CONTRACT_END_DAYS}일 뒤 회사의 모든 데이터를 지웁니다. 그 전에는 취소할 수 있습니다.`);
}

export async function cancelContractEndAction() {
  const hr = await requireHR();
  if (!hr.org.contractEndedAt) go("/hr/settings", "기록된 계약 종료가 없습니다.", true);
  await setContractEnded(hr.orgId, false, actorOf(hr));
  go("/hr/settings", "계약 종료 기록을 취소했습니다. 데이터는 지우지 않습니다.");
}

// 회사 전체 즉시 삭제(계약 종료를 먼저 기록한 회사만). 폼: confirm(회사 이름), confirm2("삭제")
export async function deleteOrganizationAction(f: FormData) {
  const hr = await requireHR();
  if (!hr.org.contractEndedAt) go("/hr/settings", "먼저 계약 종료를 기록해 주세요.", true);
  if (s(f, "confirm", 200) !== hr.org.name || s(f, "confirm2", 10) !== "삭제") go("/hr/settings", `회사 이름(${hr.org.name})과 "삭제"를 그대로 적어 주세요.`, true);
  await deleteOrganization(hr.orgId);
  await endSession();
  redirect(`/login?m=${encodeURIComponent("회사의 모든 데이터를 지웠습니다.")}`);
}

/* ---------- 문항 은행(기획 docs/specs/2026-12-16-hr-admin-feedback.md 1·2절) ---------- */
// 모든 동작은 requireHR()의 회사(orgId)로 lib/bank.ts를 부른다. 폼이 보낸 id가 다른 회사 것이면 lib가 찾지 못해 아무것도 바뀌지 않는다.
// 문항 추가·고치기와 AI 만들기는 칸별 이유를 돌려주려고 useActionState 모양((prev, formData) => state)이다. 성공하면 이동한다.
const bankBack = (f: FormData, fallback = "/hr/bank") => { const b = s(f, "back", 300); return b.startsWith("/hr/") && !b.startsWith("//") ? b : fallback; };
const ids = (f: FormData, k = "q") => [...new Set(f.getAll(k).map(String).filter(Boolean))].slice(0, 500);

export type BankFormState = { errors: BankFieldErrors; values?: { text: string; dim: string; folderId: string } } | null;

// 문항 추가(id 없음)·고치기(id 있음). 칸: text, dim(dir…change, cmt), folder(폴더 id, 빈 값 = 분류 없음), back(돌아갈 주소)
export async function saveBankQuestion(_prev: BankFormState, f: FormData): Promise<BankFormState> {
  const hr = await requireHR();
  const id = s(f, "id", 40);
  const input = { text: s(f, "text", 500), dim: s(f, "dim", 20), folderId: s(f, "folder", 40) || null };
  const r = id ? await updateBankQuestion(hr.orgId, id, input) : await createBankQuestion(hr.orgId, hr.id, input);
  if (!r.ok) return { errors: r.errors, values: { text: input.text, dim: input.dim, folderId: input.folderId ?? "" } };
  revalidatePath("/hr/bank");
  go(bankBack(f), id ? "문항을 고쳤습니다. 이미 만든 설문은 바뀌지 않습니다." : "문항을 추가했습니다.");
  return null;
}

// 지우기(Q5). 칸: q(여러 개), confirm("on"이면 설문에 쓴 문항도 숨김 처리). 쓴 문항이 있는데 confirm이 없으면 지우지 않고 묻는다.
export async function deleteBankQuestionsAction(f: FormData) {
  const hr = await requireHR();
  const list = ids(f);
  const p = await bankDeletePreview(hr.orgId, list);
  if (!p.found) go(bankBack(f), "지울 문항을 골라 주세요.", true);
  if (p.used && s(f, "confirm") !== "on") go(bankBack(f), `설문에 쓴 문항이 ${p.used}개 있습니다. 이미 만든 설문은 바뀌지 않습니다. 확인 후 다시 지워 주세요.`, true);
  const r = await deleteBankQuestions(hr.orgId, list);
  revalidatePath("/hr/bank");
  go(bankBack(f), `${r.hard + r.soft}개를 지웠습니다.${r.soft ? " 이미 만든 설문은 바뀌지 않습니다." : ""}`);
}

// 폴더로 옮기기(Q7). 칸: q(여러 개), folder(폴더 id, 빈 값 = 분류 없음)
export async function moveBankQuestionsAction(f: FormData) {
  const hr = await requireHR();
  const n = await moveBankQuestions(hr.orgId, ids(f), s(f, "folder", 40) || null);
  if (n == null) go(bankBack(f), "폴더를 찾을 수 없습니다.", true);
  revalidatePath("/hr/bank");
  go(bankBack(f), `${n}개를 옮겼습니다.`);
}

// AI 문항 확인(G4). 칸: q(여러 개)
export async function confirmBankQuestionsAction(f: FormData) {
  const hr = await requireHR();
  const n = await confirmBankQuestions(hr.orgId, ids(f));
  revalidatePath("/hr/bank");
  go(bankBack(f), n ? `${n}개를 확인했습니다. 이제 설문에 고를 수 있습니다.` : "확인할 검토 전 문항이 없습니다.", !n);
}

// 폴더 만들기·이름 바꾸기·지우기(Q6). 칸: name / id, name / id
export async function createFolderAction(f: FormData) {
  const hr = await requireHR();
  const r = await createFolder(hr.orgId, s(f, "name", 100));
  if (!r.ok) go(bankBack(f), r.error, true);
  revalidatePath("/hr/bank");
  go(r.ok ? `/hr/bank?folder=${r.id}` : "/hr/bank", "폴더를 만들었습니다.");
}
export async function renameFolderAction(f: FormData) {
  const hr = await requireHR();
  const r = await renameFolder(hr.orgId, s(f, "id", 40), s(f, "name", 100));
  if (!r.ok) go(bankBack(f), r.error, true);
  revalidatePath("/hr/bank");
  go(bankBack(f), "폴더 이름을 바꿨습니다.");
}
export async function deleteFolderAction(f: FormData) {
  const hr = await requireHR();
  const r = await deleteFolder(hr.orgId, s(f, "id", 40));
  if (!r) go("/hr/bank", "폴더를 찾을 수 없습니다.", true);
  revalidatePath("/hr/bank");
  go("/hr/bank", `폴더를 지웠습니다.${r!.moved ? ` 문항 ${r!.moved}개는 분류 없음으로 옮겼습니다.` : ""}`);
}

// 준비 중 설문에 은행 문항 더 넣기(설문 상세·고르기 화면). 칸: id(설문), bankq(여러 개). 같은 문항은 두 번 넣지 않는다.
export async function addBankToSurvey(f: FormData) {
  const { hr, sv } = await ownSurvey(s(f, "id"));
  if (sv.status !== "DRAFT") go(`/hr/surveys/${sv.id}`, "배포한 설문은 문항을 바꿀 수 없습니다.", true);
  const cur = await db.question.findMany({ where: { surveyId: sv.id }, select: { order: true, bankId: true } });
  const have = new Set(cur.map((q) => q.bankId).filter(Boolean));
  const add = (await pickBankQuestions(hr.orgId, f.getAll("bankq").map(String))).filter((q) => !have.has(q.bankId));
  const start = cur.reduce((m, q) => Math.max(m, q.order + 1), 0);
  if (add.length) await db.question.createMany({ data: add.map((q, i) => ({ surveyId: sv.id, order: start + i, text: q.text, dim: q.dim, open: q.open, bankId: q.bankId })) });
  go(`/hr/surveys/${sv.id}`, add.length ? `문항 ${add.length}개를 넣었습니다.` : "넣을 수 있는 문항이 없습니다.", !add.length);
}

// 측정 목표로 AI 문항 만들기(G). 칸: goals(줄마다 목표, 1~5줄, 줄마다 100자 이하), per(2~5), open("on"), principles("on" = 회사 리더상 포함),
// folder(기존 폴더 id) 또는 newFolder(새 폴더 이름, 비우면 "AI · 12/16"). 만든 문항은 모두 "검토 전"으로 저장한다.
// 리더 정보(이름·JD·진단)는 보내지 않는다. 사용량 kind survey, 회사 하루 한도(orgGate) 그대로.
export type GenState = {
  ok: boolean;
  error?: string; // 화면 위 안내(키 없음, 한도, AI 답 없음)
  fieldErrors?: { goals?: string };
  folderId?: string | null;
  per?: number;
  items?: { id: string; goal: number; goalText: string; text: string; dim: string; open: boolean; checks: string[] }[];
  skipped?: GoalSkip[];
} | null;

export async function generateBankItems(_prev: GenState, f: FormData): Promise<GenState> {
  const hr = await requireHR();
  const g = parseGoals(s(f, "goals", 2000));
  if (g.error) return { ok: false, fieldErrors: { goals: g.error } };
  if (!aiReady()) return { ok: false, error: "AI 연결이 설정되지 않아 문항을 만들 수 없습니다. 문항 추가로 직접 넣어 주세요." };
  const input = { goals: g.goals, perGoal: clampPer(Number(s(f, "per", 2) || 3)), withOpen: s(f, "open") === "on", principles: s(f, "principles") === "on" ? hr.org.leaderPrinciples : "" };
  const r = await withAi({ orgId: hr.orgId, userId: hr.id, kind: "survey" }, () => generateFromGoals(input));
  if (!r.ok) return { ok: false, error: r.error, skipped: r.skipped };
  const saved = await saveGeneratedItems(hr.orgId, hr.id, r.items, { folderId: s(f, "folder", 40) || null, newFolder: s(f, "newFolder", 100) });
  if (!saved.ok) return { ok: false, error: saved.error, skipped: r.skipped };
  revalidatePath("/hr/bank");
  return {
    ok: true, folderId: saved.folderId, per: r.per, skipped: r.skipped,
    items: r.items.map((it, i) => ({ id: saved.ids[i], goal: it.goal, goalText: it.goalText, text: it.text, dim: it.dim, open: it.open, checks: it.checks })),
  };
}
