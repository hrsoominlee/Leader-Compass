// 회사 문항 은행(기획 docs/specs/2026-12-16-hr-admin-feedback.md 1절 Q, 2절 G 저장).
// 모든 함수는 첫 인자 orgId(로그인한 HR의 회사)로 거른다. 화면·서버 액션은 클라이언트가 보낸 회사 값을 쓰지 않는다.
// 설문 문항은 은행 문구의 복사본(Question.bankId만 이어 둠)이라, 은행에서 고치거나 지워도 이미 만든 설문은 바뀌지 않는다.
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { BANK } from "./survey-gen";
import { DIMS, isDim } from "./dims";
import type { GoalItem } from "./bank-gen";

export const BANK_MAX_QUESTIONS = 2000; // 회사당(지우지 않은 문항)
export const BANK_MAX_FOLDERS = 100;
export const BANK_TEXT_MIN = 5;
export const BANK_TEXT_MAX = 120;
export const FOLDER_NAME_MAX = 30;
export const SEED_FOLDER = "기본 문항";
export const ORIGIN_LABEL = { SEED: "기본", HR: "HR", AI: "AI" } as const;
export const STATUS_LABEL = { REVIEW: "검토 전", READY: "사용 가능" } as const;
export type BankOrigin = keyof typeof ORIGIN_LABEL;

// 영역 고르기 목록(공통 6영역 + 주관식)
export const BANK_DIM_OPTIONS = [...Object.entries(DIMS).map(([value, label]) => ({ value, label })), { value: "cmt", label: "주관식" }];

/* ---------- 기본 문항 복사(Q1) ---------- */
// 회사가 은행을 처음 열 때 한 번. bankSeededAt을 조건부로 채운 요청만 복사하므로 동시에 열어도 한 번만 들어간다.
export async function ensureBank(orgId: string) {
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { bankSeededAt: true } });
  if (!org || org.bankSeededAt) return false;
  return db.$transaction(async (tx) => {
    const mark = await tx.organization.updateMany({ where: { id: orgId, bankSeededAt: null }, data: { bankSeededAt: new Date() } });
    if (mark.count !== 1) return false;
    const folder = await tx.questionFolder.upsert({ where: { orgId_name: { orgId, name: SEED_FOLDER } }, create: { orgId, name: SEED_FOLDER, order: 0 }, update: {} });
    const t0 = Date.now();
    await tx.bankQuestion.createMany({ data: BANK.map((q, i) => ({ orgId, folderId: folder.id, text: q.text, dim: q.dim, open: !!q.open, origin: "SEED", status: "READY", createdAt: new Date(t0 + i) })) });
    return true;
  });
}

/* ---------- 조회 ---------- */
export type BankFolderView = { id: string; name: string; order: number; count: number };
export type BankQuestionView = {
  id: string; text: string; dim: string; open: boolean; origin: string; status: string; goal: string; checks: string[];
  folderId: string | null; folderName: string | null; usedIn: number; updatedAt: Date;
};
// folder: 폴더 id, "none"(분류 없음), "review"(검토 전 모두), 빈 값(모두)
export type BankFilter = { folder?: string; q?: string };

const live = (orgId: string) => ({ orgId, deletedAt: null });
const order = [{ createdAt: "asc" as const }, { id: "asc" as const }];

// 쓴 설문 수(Q10): 이 회사 설문에서 이 문항을 고른 설문 개수(같은 설문 안 중복은 1).
export async function usedInCounts(orgId: string, ids: string[]) {
  const m = new Map<string, number>();
  if (!ids.length) return m;
  const g = await db.question.groupBy({ by: ["bankId", "surveyId"], where: { bankId: { in: ids }, survey: { orgId } } });
  for (const r of g) if (r.bankId) m.set(r.bankId, (m.get(r.bankId) ?? 0) + 1);
  return m;
}

// /hr/bank 화면 한 번에: 폴더 목록(개수), 분류 없음·검토 전·전체 개수, 고른 폴더의 문항
export async function listBank(orgId: string, filter: BankFilter = {}) {
  await ensureBank(orgId);
  const [folders, counts, unfiled, review, total] = await Promise.all([
    db.questionFolder.findMany({ where: { orgId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, order: true } }),
    db.bankQuestion.groupBy({ by: ["folderId"], where: live(orgId), _count: { _all: true } }),
    db.bankQuestion.count({ where: { ...live(orgId), folderId: null } }),
    db.bankQuestion.count({ where: { ...live(orgId), status: "REVIEW" } }),
    db.bankQuestion.count({ where: live(orgId) }),
  ]);
  const cnt = new Map(counts.map((c) => [c.folderId, c._count._all]));
  const where: Prisma.BankQuestionWhereInput = { ...live(orgId) };
  const f = filter.folder ?? "";
  if (f === "none") where.folderId = null;
  else if (f === "review") where.status = "REVIEW";
  else if (f) where.folderId = folders.some((x) => x.id === f) ? f : "__none__";
  const q = (filter.q ?? "").trim().slice(0, 60);
  if (q) where.text = { contains: q, mode: "insensitive" };
  const rows = await db.bankQuestion.findMany({ where, orderBy: order, take: BANK_MAX_QUESTIONS, include: { folder: { select: { name: true } } } });
  const used = await usedInCounts(orgId, rows.map((r) => r.id));
  const questions: BankQuestionView[] = rows.map((r) => ({
    id: r.id, text: r.text, dim: r.dim, open: r.open, origin: r.origin, status: r.status, goal: r.goal, checks: r.checks,
    folderId: r.folderId, folderName: r.folder?.name ?? null, usedIn: used.get(r.id) ?? 0, updatedAt: r.updatedAt,
  }));
  return {
    folders: folders.map((x) => ({ ...x, count: cnt.get(x.id) ?? 0 })) as BankFolderView[],
    unfiled, review, total, questions,
  };
}

export async function getBankQuestion(orgId: string, id: string) {
  const r = await db.bankQuestion.findFirst({ where: { id, ...live(orgId) }, include: { folder: { select: { name: true } } } });
  if (!r) return null;
  const used = await usedInCounts(orgId, [r.id]);
  return { ...r, folderName: r.folder?.name ?? null, usedIn: used.get(r.id) ?? 0 };
}

// 설문 만들기(Q8·Q9): 폴더별 문항. 검토 전 문항도 보여 주되 selectable=false(회색, "검토 전" 칩).
export async function bankForPicking(orgId: string) {
  await ensureBank(orgId);
  const [folders, rows] = await Promise.all([
    db.questionFolder.findMany({ where: { orgId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } }),
    db.bankQuestion.findMany({ where: live(orgId), orderBy: order, select: { id: true, text: true, dim: true, open: true, status: true, folderId: true } }),
  ]);
  const used = await usedInCounts(orgId, rows.map((r) => r.id));
  const item = (r: (typeof rows)[number]) => ({ ...r, usedIn: used.get(r.id) ?? 0, selectable: r.status === "READY" });
  return {
    folders: folders.map((f) => ({ ...f, questions: rows.filter((r) => r.folderId === f.id).map(item) })),
    unfiled: rows.filter((r) => !r.folderId).map(item),
  };
}

// 고른 문항을 설문 문항 모양으로(폴더 순, 폴더 안 순, 분류 없음은 맨 뒤). 다른 회사·지운·검토 전 문항은 빠진다.
export async function pickBankQuestions(orgId: string, ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))].slice(0, 200);
  if (!uniq.length) return [];
  const rows = await db.bankQuestion.findMany({
    where: { id: { in: uniq }, ...live(orgId), status: "READY" },
    orderBy: order,
    include: { folder: { select: { order: true, createdAt: true } } },
  });
  const key = (r: (typeof rows)[number]) => (r.folder ? [0, r.folder.order, r.folder.createdAt.getTime()] : [1, 0, 0]);
  rows.sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
    return a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
  });
  return rows.map((r) => ({ text: r.text, dim: r.dim, open: r.open || r.dim === "cmt", bankId: r.id }));
}

/* ---------- 문항 쓰기(Q2~Q5, Q7) ---------- */
export type BankInput = { text: string; dim: string; folderId?: string | null };
export type BankFieldErrors = Partial<Record<"text" | "dim" | "folder" | "form", string>>;
export type BankWrite = { ok: true; id: string } | { ok: false; errors: BankFieldErrors };

const normText = (t: string) => t.replace(/\s+/g, " ").trim();

// 칸별 이유(Q3). folderId는 이 회사 폴더여야 한다.
export async function validateBankInput(orgId: string, input: BankInput): Promise<{ errors: BankFieldErrors; data?: { text: string; dim: string; open: boolean; folderId: string | null } }> {
  const errors: BankFieldErrors = {};
  const text = normText(input.text ?? "");
  if (text.length < BANK_TEXT_MIN || text.length > BANK_TEXT_MAX) errors.text = `문구는 ${BANK_TEXT_MIN}~${BANK_TEXT_MAX}자로 적어 주세요. 지금 ${text.length}자예요.`;
  const dim = (input.dim ?? "").trim();
  if (!isDim(dim) && dim !== "cmt") errors.dim = "영역을 골라 주세요.";
  let folderId: string | null = input.folderId || null;
  if (folderId && !(await db.questionFolder.findFirst({ where: { id: folderId, orgId }, select: { id: true } }))) { errors.folder = "폴더를 찾을 수 없어요."; folderId = null; }
  if (Object.keys(errors).length) return { errors };
  return { errors, data: { text, dim, open: dim === "cmt", folderId } };
}

export async function createBankQuestion(orgId: string, userId: string | null, input: BankInput): Promise<BankWrite> {
  await ensureBank(orgId);
  const v = await validateBankInput(orgId, input);
  if (!v.data) return { ok: false, errors: v.errors };
  if ((await db.bankQuestion.count({ where: live(orgId) })) >= BANK_MAX_QUESTIONS) return { ok: false, errors: { form: `문항은 회사당 ${BANK_MAX_QUESTIONS.toLocaleString()}개까지 둘 수 있어요. 쓰지 않는 문항을 지운 뒤 추가해 주세요.` } };
  const r = await db.bankQuestion.create({ data: { orgId, ...v.data, origin: "HR", status: "READY", createdById: userId } });
  return { ok: true, id: r.id };
}

// 고치기(Q4). 은행 문구만 바뀌고, 이 문항을 쓴 설문(Question)은 복사본이라 그대로다.
// AI 문항을 HR이 고쳐 저장해도 검토 상태는 그대로(확인은 confirmBankQuestions로 따로).
export async function updateBankQuestion(orgId: string, id: string, input: BankInput): Promise<BankWrite> {
  const cur = await db.bankQuestion.findFirst({ where: { id, ...live(orgId) }, select: { id: true, origin: true, text: true } });
  if (!cur) return { ok: false, errors: { form: "문항을 찾을 수 없어요." } };
  const v = await validateBankInput(orgId, input);
  if (!v.data) return { ok: false, errors: v.errors };
  // AI 문항 문구를 HR이 고치면 생성 때 걸린 원칙 칩은 더는 맞지 않아 비운다.
  const checks = cur.origin === "AI" && cur.text !== v.data.text ? { checks: [] as string[] } : {};
  await db.bankQuestion.updateMany({ where: { id, ...live(orgId) }, data: { ...v.data, ...checks } });
  return { ok: true, id };
}

// 지우기 전 확인(Q5): 설문에 쓴 문항이 있으면 화면이 "이미 만든 설문은 바뀌지 않습니다"를 묻는다.
export async function bankDeletePreview(orgId: string, ids: string[]) {
  const rows = await db.bankQuestion.findMany({ where: { id: { in: ids }, ...live(orgId) }, select: { id: true } });
  const used = await usedInCounts(orgId, rows.map((r) => r.id));
  const usedIds = rows.filter((r) => used.has(r.id)).map((r) => r.id);
  return { found: rows.length, used: usedIds.length, unused: rows.length - usedIds.length, usedIds };
}

// 지우기(Q5): 설문에 쓴 적 없으면 DB에서 지우고, 쓴 적 있으면 deletedAt만 채운다(되살리기 없음).
// 설문에 쓴 적 = 어느 설문(준비 중 포함)의 Question.bankId가 이 문항. 설문 자체를 지우면 쓴 적에서도 빠진다.
export async function deleteBankQuestions(orgId: string, ids: string[]) {
  const p = await bankDeletePreview(orgId, ids);
  const usedSet = new Set(p.usedIds);
  const rows = await db.bankQuestion.findMany({ where: { id: { in: ids }, ...live(orgId) }, select: { id: true } });
  const hardIds = rows.map((r) => r.id).filter((id) => !usedSet.has(id));
  const [hard, soft] = await db.$transaction([
    db.bankQuestion.deleteMany({ where: { id: { in: hardIds }, orgId } }),
    db.bankQuestion.updateMany({ where: { id: { in: p.usedIds }, ...live(orgId) }, data: { deletedAt: new Date() } }),
  ]);
  return { hard: hard.count, soft: soft.count };
}

// 폴더로 옮기기(Q7). folderId null = 분류 없음. 다른 회사 폴더면 null(아무것도 바꾸지 않음).
export async function moveBankQuestions(orgId: string, ids: string[], folderId: string | null) {
  if (folderId && !(await db.questionFolder.findFirst({ where: { id: folderId, orgId }, select: { id: true } }))) return null;
  const r = await db.bankQuestion.updateMany({ where: { id: { in: ids }, ...live(orgId) }, data: { folderId } });
  return r.count;
}

// AI 문항 확인(G4): 검토 전 → 사용 가능
export async function confirmBankQuestions(orgId: string, ids: string[]) {
  const r = await db.bankQuestion.updateMany({ where: { id: { in: ids }, ...live(orgId), status: "REVIEW" }, data: { status: "READY" } });
  return r.count;
}

/* ---------- 폴더(Q6) ---------- */
export type FolderWrite = { ok: true; id: string } | { ok: false; error: string };
const folderName = (n: string) => normText(n).slice(0, FOLDER_NAME_MAX + 1);
const nameErr = (n: string) => (!n ? "폴더 이름을 적어 주세요." : n.length > FOLDER_NAME_MAX ? `폴더 이름은 ${FOLDER_NAME_MAX}자까지예요.` : null);
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export async function createFolder(orgId: string, rawName: string): Promise<FolderWrite> {
  const name = folderName(rawName);
  const err = nameErr(name);
  if (err) return { ok: false, error: err };
  const [n, last] = await Promise.all([
    db.questionFolder.count({ where: { orgId } }),
    db.questionFolder.findFirst({ where: { orgId }, orderBy: { order: "desc" }, select: { order: true } }),
  ]);
  if (n >= BANK_MAX_FOLDERS) return { ok: false, error: `폴더는 ${BANK_MAX_FOLDERS}개까지 만들 수 있어요.` };
  try {
    const f = await db.questionFolder.create({ data: { orgId, name, order: (last?.order ?? 0) + 1 } });
    return { ok: true, id: f.id };
  } catch (e) {
    if (isUnique(e)) return { ok: false, error: "같은 이름의 폴더가 있어요." };
    throw e;
  }
}

export async function renameFolder(orgId: string, id: string, rawName: string): Promise<FolderWrite> {
  const name = folderName(rawName);
  const err = nameErr(name);
  if (err) return { ok: false, error: err };
  try {
    const r = await db.questionFolder.updateMany({ where: { id, orgId }, data: { name } });
    return r.count ? { ok: true, id } : { ok: false, error: "폴더를 찾을 수 없어요." };
  } catch (e) {
    if (isUnique(e)) return { ok: false, error: "같은 이름의 폴더가 있어요." };
    throw e;
  }
}

// 폴더 지우기: 안의 문항(지운 문항 포함)은 분류 없음으로 옮기고 지우지 않는다.
export async function deleteFolder(orgId: string, id: string) {
  return db.$transaction(async (tx) => {
    const f = await tx.questionFolder.findFirst({ where: { id, orgId }, select: { id: true } });
    if (!f) return null;
    const moved = await tx.bankQuestion.updateMany({ where: { folderId: f.id, orgId }, data: { folderId: null } });
    await tx.questionFolder.deleteMany({ where: { id: f.id, orgId } });
    return { moved: moved.count };
  });
}

/* ---------- AI 문항 저장(G1) ---------- */
// 기본 새 폴더 이름: "AI · 12/16"(한국 날짜). 같은 이름이 있으면 그 폴더에 넣는다.
export function aiFolderName(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return `AI · ${k.getUTCMonth() + 1}/${k.getUTCDate()}`;
}

export type GenTarget = { folderId?: string | null; newFolder?: string };
// 모두 origin AI, status REVIEW, goal = 해당 목표 문장, checks = 걸린 원칙 코드. 한도를 넘으면 하나도 저장하지 않는다.
export async function saveGeneratedItems(orgId: string, userId: string | null, items: GoalItem[], target: GenTarget) {
  await ensureBank(orgId);
  if (!items.length) return { ok: true as const, folderId: target.folderId ?? null, ids: [] as string[] };
  if ((await db.bankQuestion.count({ where: live(orgId) })) + items.length > BANK_MAX_QUESTIONS)
    return { ok: false as const, error: `문항은 회사당 ${BANK_MAX_QUESTIONS.toLocaleString()}개까지 둘 수 있어요.` };
  let folderId: string | null = null;
  if (target.folderId) {
    const f = await db.questionFolder.findFirst({ where: { id: target.folderId, orgId }, select: { id: true } });
    if (!f) return { ok: false as const, error: "폴더를 찾을 수 없어요." };
    folderId = f.id;
  } else {
    const name = folderName(target.newFolder || aiFolderName());
    const ex = await db.questionFolder.findFirst({ where: { orgId, name }, select: { id: true } });
    if (ex) folderId = ex.id;
    else {
      const c = await createFolder(orgId, name);
      if (!c.ok) return { ok: false as const, error: c.error };
      folderId = c.id;
    }
  }
  const t0 = Date.now();
  const ids = await db.$transaction(items.map((it, i) => db.bankQuestion.create({
    data: { orgId, folderId, text: it.text.slice(0, BANK_TEXT_MAX), dim: it.dim, open: it.open, origin: "AI", status: "REVIEW", goal: it.goalText, checks: it.checks, createdById: userId, createdAt: new Date(t0 + i) },
    select: { id: true },
  })));
  return { ok: true as const, folderId, ids: ids.map((x) => x.id) };
}
