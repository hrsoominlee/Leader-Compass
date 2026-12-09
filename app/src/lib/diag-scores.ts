// 구조화 진단(척도별 점수 줄) 저장·수정·확정·조회. 기획서 docs/specs/2026-12-09-structured-diagnostics.md 4~5장.
// 모든 함수는 orgId를 받아 그 회사 데이터만 다룬다. 화면(서버 액션)은 세션의 orgId를 넘긴다.
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { DIMS } from "./dims";
import { computeBand, defaultRange, getInstrument, isRaterGroup, isScoreType, matchScale, parentOfSubscale, scalesOf, SCORE_TYPES, type LowReason } from "./instruments";
import { computeSignals, type Signal, type SignalRow } from "./diag-signals";
import { purgeDiagnosticFiles } from "./diag-files";

/* ---------- 입력 모양(AI 추출·HR 입력 공통) ---------- */
export type ScoreInput = {
  scaleKey?: string | null;
  scaleLabel: string;
  parentScaleKey?: string | null;
  dim?: string | null;
  scoreType: string;
  subtype?: string | null;
  value?: number | null;
  valueText?: string | null;
  min?: number | null;
  max?: number | null;
  raterGroup?: string | null;
  raterCount?: number | null;
  bandPrinted?: string | null;
  norm?: string | null;
  evidence?: { page?: number | null; locator?: string | null; readFrom?: "printed_number" | "chart_reading" | "text" | null } | null;
  confidence?: "high" | "medium" | "low" | null;
  confidenceReasons?: string[] | null; // AI가 붙인 이유(scan_image, conflict 등). 범위·구간·응답 수 검사는 여기서 다시 한다.
  note?: string | null;
};

export type Origin = "ai" | "hr_edited" | "hr_added" | "system";
export type ScoreData = {
  scaleKey: string | null; scaleLabel: string; parentScaleKey: string | null; dim: string | null; scoreType: string; subtype: string | null;
  value: number | null; valueText: string | null; min: number | null; max: number | null; raterGroup: string; raterCount: number | null;
  bandPrinted: string | null; bandComputed: string | null; bandConfirmed: boolean; norm: string | null;
  evidencePage: number | null; evidenceLocator: string; evidenceReadFrom: string | null;
  confidence: string; confidenceReasons: string[]; resolved: boolean; origin: Origin; note: string;
};

const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const AI_REASONS: LowReason[] = ["chart_reading", "label_fuzzy", "conflict", "subscale_sum", "scan_image"];

// 점수 줄 하나를 스키마로 정리하고 검사한다(순수 함수). errors가 있으면 HR 입력은 저장하지 않는다.
// AI 입력의 범위 밖 값은 저장하되 신뢰도 낮음(out_of_range)으로 둔다.
export function normalizeScore(instrumentKey: string, x: ScoreInput, origin: Origin): { data: ScoreData; errors: string[] } {
  const errors: string[] = [];
  const reasons = new Set<LowReason>((x.confidenceReasons ?? []).filter((r): r is LowReason => AI_REASONS.includes(r as LowReason)));
  const scaleLabel = str(x.scaleLabel, 80) ?? "";
  if (!scaleLabel) errors.push("척도 이름이 없습니다.");
  const scoreType = isScoreType(x.scoreType) ? x.scoreType : null;
  if (!scoreType) errors.push(`점수 유형을 알 수 없습니다: ${x.scoreType}`);
  const ins = getInstrument(instrumentKey);
  const closed = (ins.scales?.length ?? 0) > 0;

  // 척도 키: 스키마 척도 → 하위척도 → 열린 척도
  let scaleKey = str(x.scaleKey, 60);
  let parent = str(x.parentScaleKey, 80);
  if (closed) {
    // 결과지 이름이 스키마 이름·한국어 이름과 맞으면 그 척도. 이름은 안 맞는데 AI가 준 키가 스키마에 있으면 그 키 + label_fuzzy.
    const m = parent ? null : matchScale(instrumentKey, scaleLabel);
    const byKey = parent || m ? null : scalesOf(instrumentKey).find((sc) => sc.key === scaleKey);
    const p = parent || m || byKey ? null : parentOfSubscale(instrumentKey, scaleLabel);
    if (m) scaleKey = m.scale.key;
    else if (byKey) reasons.add("label_fuzzy");
    else if (p) { parent = p; scaleKey = null; }
    else if (!parent) { scaleKey = null; reasons.add("label_fuzzy"); }
  }
  const isSub = !!parent;

  const value = num(x.value);
  const valueText = str(x.valueText, 40);
  const kind = scoreType ? SCORE_TYPES[scoreType].valueKind : "number";
  if (kind !== "text" && x.value != null && value == null) errors.push("값이 숫자가 아닙니다.");
  if (kind === "integer" && value != null && !Number.isInteger(value)) errors.push("값은 정수여야 합니다.");

  const rng = scoreType ? defaultRange(instrumentKey, scoreType) : null;
  const min = num(x.min) ?? (scoreType === "rating" ? rng?.[0] ?? null : null);
  const max = num(x.max) ?? (scoreType === "rating" || scoreType === "raw_count" ? rng?.[1] ?? null : null);
  const lo = scoreType === "rating" ? min : rng?.[0] ?? (scoreType === "raw_count" ? 0 : null);
  const hi = scoreType === "rating" || scoreType === "raw_count" ? max : rng?.[1] ?? null;
  if (value != null && ((lo != null && value < lo) || (hi != null && value > hi))) {
    if (origin === "ai") reasons.add("out_of_range");
    else errors.push(`값이 범위(${lo ?? ""}~${hi ?? ""}) 밖입니다.`);
  }

  const raterGroup = x.raterGroup && isRaterGroup(x.raterGroup) ? x.raterGroup : "self";
  const raterCount = num(x.raterCount);
  if (raterCount != null && (raterCount < 0 || !Number.isInteger(raterCount))) errors.push("응답 수는 0 이상 정수여야 합니다.");
  if (ins.family === "multi_rater" && scoreType === "rating" && raterGroup !== "self" && raterGroup !== "norm" && raterCount == null) reasons.add("rater_count_missing");

  const bandPrinted = str(x.bandPrinted, 40);
  const comp = computeBand(instrumentKey, scaleKey, value, isSub);
  if (bandPrinted && comp && bandPrinted.toLowerCase() !== comp.band.toLowerCase()) reasons.add("band_mismatch");
  const readFrom = x.evidence?.readFrom && ["printed_number", "chart_reading", "text"].includes(x.evidence.readFrom) ? x.evidence.readFrom : null;
  if (readFrom === "chart_reading") reasons.add("chart_reading");
  if (scoreType === "position") reasons.add("chart_reading");
  if (value == null && !valueText) reasons.add("missing_expected");

  const low = reasons.size > 0 || x.confidence === "low";
  const page = num(x.evidence?.page);
  return {
    errors,
    data: {
      scaleKey, scaleLabel, parentScaleKey: parent, dim: str(x.dim, 10) && (x.dim! in DIMS) ? x.dim! : null,
      scoreType: scoreType ?? "raw_score", subtype: str(x.subtype, 20),
      value, valueText, min, max, raterGroup, raterCount,
      bandPrinted, bandComputed: bandPrinted ? null : comp?.band ?? null, bandConfirmed: false,
      norm: str(x.norm, 60), evidencePage: page != null && page >= 1 ? Math.round(page) : null,
      evidenceLocator: str(x.evidence?.locator, 60) ?? "", evidenceReadFrom: readFrom,
      confidence: low ? "low" : x.confidence === "medium" ? "medium" : "high",
      confidenceReasons: [...reasons], resolved: origin !== "ai", origin,
      note: str(x.note, 40) ?? "",
    },
  };
}

// 스키마상 있어야 하는데 값이 있는 줄이 없는 주척도(본인 점수 기준). 열린 척도 진단은 빈 배열.
export function missingScales(instrumentKey: string, rows: { scaleKey: string | null; parentScaleKey: string | null; value: number | null; valueText?: string | null }[]) {
  return scalesOf(instrumentKey).filter((s) => !rows.some((r) => r.scaleKey === s.key && !r.parentScaleKey && (r.value != null || r.valueText)));
}

// 빠진 척도를 값 없는 줄로 미리 깐다(AI가 못 찾은 척도, AI 미연결 때 HR 직접 입력용 빈 표).
export function placeholderInputs(instrumentKey: string, existing: Parameters<typeof missingScales>[1] = []): ScoreInput[] {
  return missingScales(instrumentKey, existing).map((s) => ({ scaleKey: s.key, scaleLabel: s.name, scoreType: s.scoreType, value: null, confidenceReasons: ["missing_expected"] }));
}

/* ---------- 만들기 ---------- */
// AI 추출(lib/extract.ts)이 돌려주는 진단 한 건
export type ExtractedDiagnostic = {
  instrumentKey: string; // 스키마 키 또는 generic
  detectedBy: "auto" | "hr";
  name: string; // 결과지에 적힌 진단 이름(없으면 스키마 표시 이름)
  takenOn?: string | null; // YYYY-MM
  norm?: string | null;
  reportEdition?: string | null;
  pageCount?: number | null;
  scores: ScoreInput[];
};

async function leaderOf(orgId: string, leaderId: string) {
  const L = await db.user.findFirst({ where: { id: leaderId, orgId, role: "LEADER" }, select: { id: true } });
  if (!L) throw new Error("리더를 찾을 수 없습니다.");
  return L;
}

// 결과지 한 장에서 나온 진단(여러 건일 수 있음)을 "확인 전"으로 만든다. 빠진 척도는 값 없는 줄로 깐다.
export async function createStructuredDiagnostics(orgId: string, leaderId: string, items: ExtractedDiagnostic[], opts: { fileName?: string; fileId?: string | null; replacesId?: string | null } = {}) {
  await leaderOf(orgId, leaderId);
  const replaces = opts.replacesId ? await db.diagnostic.findFirst({ where: { id: opts.replacesId, orgId, leaderId, legacy: true }, select: { id: true } }) : null;
  const ids: string[] = [];
  for (const it of items) {
    const key = getInstrument(it.instrumentKey).key;
    const rows = it.scores.map((x) => normalizeScore(key, x, "ai").data);
    const all = [...rows, ...placeholderInputs(key, rows).map((x) => normalizeScore(key, x, "ai").data)];
    const d = await db.diagnostic.create({
      data: {
        orgId, leaderId, kind: "FILE", fileName: (opts.fileName ?? "").slice(0, 200), fileId: opts.fileId ?? null,
        name: (it.name || getInstrument(key).displayName).slice(0, 80), takenOn: (it.takenOn ?? "").slice(0, 20),
        instrument: key, detectedBy: it.detectedBy, norm: (it.norm ?? "").slice(0, 60), reportEdition: (it.reportEdition ?? "").slice(0, 60), pageCount: it.pageCount ?? null,
        strengths: [], devAreas: [], risks: [], replacesId: replaces?.id ?? null,
        scores: { create: all.map((r, i) => ({ ...r, orgId, order: i })) },
      },
      select: { id: true },
    });
    ids.push(d.id);
  }
  return ids;
}

// AI가 연결되지 않았을 때(E5): 진단 종류를 고르면 스키마 척도 목록이 빈 값으로 깔린 표를 만든다.
export async function createEmptyStructured(orgId: string, leaderId: string, instrumentKey: string, o: { name?: string; takenOn?: string; fileName?: string; fileId?: string | null; replacesId?: string | null } = {}) {
  const [id] = await createStructuredDiagnostics(orgId, leaderId, [{ instrumentKey, detectedBy: "hr", name: o.name ?? "", takenOn: o.takenOn, scores: [] }], o);
  return id;
}

/* ---------- HR 수정 ---------- */
export type EditResult = { ok: true } | { ok: false; error: string };

async function editableDiag(orgId: string, diagnosticId: string) {
  const d = await db.diagnostic.findFirst({ where: { id: diagnosticId, orgId }, select: { id: true, instrument: true, kind: true, status: true, legacy: true } });
  if (!d || !d.instrument || d.legacy) return null;
  if (d.kind !== "FILE") return null; // 앱 설문·엑셀 집계는 원천 데이터에서 다시 만든다
  return d;
}
// 확정된 진단을 고치면 다시 "확인 전"이 된다(고친 값이 확인 없이 리더에게 가지 않게).
const reopen = (d: { id: string; status: string }) => (d.status === "CONFIRMED" ? db.diagnostic.update({ where: { id: d.id }, data: { status: "REVIEW", confirmedAt: null } }) : null);

export async function updateScore(orgId: string, scoreId: string, patch: Partial<ScoreInput>): Promise<EditResult> {
  const r = await db.diagnosticScore.findFirst({ where: { id: scoreId, orgId } });
  const d = r && (await editableDiag(orgId, r.diagnosticId));
  if (!r || !d) return { ok: false, error: "고칠 수 없는 줄입니다." };
  const cur: ScoreInput = {
    scaleKey: r.scaleKey, scaleLabel: r.scaleLabel, parentScaleKey: r.parentScaleKey, dim: r.dim, scoreType: r.scoreType, subtype: r.subtype,
    value: r.value, valueText: r.valueText, min: r.min, max: r.max, raterGroup: r.raterGroup, raterCount: r.raterCount, bandPrinted: r.bandPrinted, norm: r.norm,
    evidence: { page: r.evidencePage, locator: r.evidenceLocator, readFrom: r.evidenceReadFrom as "printed_number" | null }, note: r.note,
  };
  const n = normalizeScore(d.instrument, { ...cur, ...patch, confidenceReasons: [] }, "hr_edited");
  if (n.errors.length) return { ok: false, error: n.errors.join(" ") };
  const changed = n.data.value !== r.value || n.data.valueText !== r.valueText;
  const firstEdit = r.origin === "ai" && changed;
  await db.diagnosticScore.update({
    where: { id: r.id },
    data: {
      ...n.data, order: r.order,
      origin: r.origin === "hr_added" ? "hr_added" : changed || r.origin === "hr_edited" ? "hr_edited" : r.origin,
      ...(firstEdit ? { aiValue: r.value, aiValueText: r.valueText } : { aiValue: r.aiValue, aiValueText: r.aiValueText }),
      // HR이 고친 줄은 확인한 것으로 본다. 남은 이유(범위·구간 불일치 등)는 표시용으로 둔다.
      confidence: n.data.confidenceReasons.length ? "low" : "high", resolved: true,
    },
  });
  await reopen(d);
  return { ok: true };
}

export async function addScore(orgId: string, diagnosticId: string, x: ScoreInput): Promise<EditResult & { id?: string }> {
  const d = await editableDiag(orgId, diagnosticId);
  if (!d) return { ok: false, error: "줄을 추가할 수 없는 진단입니다." };
  const n = normalizeScore(d.instrument, { ...x, confidenceReasons: [] }, "hr_added");
  if (n.errors.length) return { ok: false, error: n.errors.join(" ") };
  if (n.data.value == null && !n.data.valueText) return { ok: false, error: "값을 넣어 주세요." };
  const order = ((await db.diagnosticScore.aggregate({ where: { diagnosticId: d.id }, _max: { order: true } }))._max.order ?? -1) + 1;
  // 같은 척도·집단의 값 없는 자리 줄은 지운다(빠진 척도를 HR이 채움).
  await db.diagnosticScore.deleteMany({ where: { diagnosticId: d.id, orgId, scaleKey: n.data.scaleKey ?? "__none__", raterGroup: n.data.raterGroup ?? "self", value: null, valueText: null } });
  const s = await db.diagnosticScore.create({ data: { ...n.data, confidence: "high", resolved: true, orgId, diagnosticId: d.id, order }, select: { id: true } });
  await reopen(d);
  return { ok: true, id: s.id };
}

export async function deleteScore(orgId: string, scoreId: string): Promise<EditResult> {
  const r = await db.diagnosticScore.findFirst({ where: { id: scoreId, orgId }, select: { id: true, diagnosticId: true } });
  const d = r && (await editableDiag(orgId, r.diagnosticId));
  if (!r || !d) return { ok: false, error: "지울 수 없는 줄입니다." };
  await db.diagnosticScore.delete({ where: { id: r.id } });
  await reopen(d);
  return { ok: true };
}

// 신뢰도 낮음 줄을 결과지와 대조했다는 "확인함" 표시
export async function resolveScore(orgId: string, scoreId: string, resolved = true): Promise<EditResult> {
  const r = await db.diagnosticScore.findFirst({ where: { id: scoreId, orgId }, select: { id: true, diagnosticId: true } });
  const d = r && (await editableDiag(orgId, r.diagnosticId));
  if (!r || !d) return { ok: false, error: "고칠 수 없는 줄입니다." };
  await db.diagnosticScore.update({ where: { id: r.id }, data: { resolved } });
  if (!resolved) await reopen(d);
  return { ok: true };
}

/* ---------- 확정 규칙 ---------- */
type BlockRow = { scaleKey: string | null; scaleLabel: string; parentScaleKey: string | null; value: number | null; valueText: string | null; confidence: string; confidenceReasons: string[]; resolved: boolean; scoreType: string; min: number | null; max: number | null };
export type ConfirmBlockers = { unresolvedLow: number; outOfRange: number; missing: { key: string; name: string }[]; noValue: boolean; canConfirm: boolean; needsMissingAck: boolean };

// 확정 가능 여부(순수 함수). 빠진 척도는 HR이 "빠진 척도 N개, 이대로 확정"을 한 번 확인(acceptMissing)하면 넘어간다.
export function confirmBlockers(instrumentKey: string, rows: BlockRow[], acceptMissing = false): ConfirmBlockers {
  const isPlaceholder = (r: BlockRow) => r.value == null && !r.valueText;
  const unresolvedLow = rows.filter((r) => !isPlaceholder(r) && r.confidence === "low" && !r.resolved).length;
  // 범위 밖 값은 "확인함"으로 넘길 수 없다. 고쳐야 한다.
  const outOfRange = rows.filter((r) => !isPlaceholder(r) && r.confidenceReasons.includes("out_of_range")).length;
  const missing = missingScales(instrumentKey, rows).map((s) => ({ key: s.key, name: s.name }));
  const noValue = !rows.some((r) => !r.parentScaleKey && !isPlaceholder(r));
  const needsMissingAck = missing.length > 0 && !acceptMissing;
  return { unresolvedLow, outOfRange, missing, noValue, needsMissingAck, canConfirm: unresolvedLow === 0 && outOfRange === 0 && !noValue && !needsMissingAck };
}

export function blockerMessage(b: ConfirmBlockers) {
  if (b.noValue) return "값이 있는 척도가 하나도 없어 확정할 수 없습니다.";
  if (b.outOfRange) return `범위 밖 값 ${b.outOfRange}줄을 고쳐 주세요.`;
  if (b.unresolvedLow) return `신뢰도 낮음 ${b.unresolvedLow}줄을 결과지와 대조해 고치거나 "확인함"으로 표시해 주세요.`;
  if (b.needsMissingAck) return `빠진 척도 ${b.missing.length}개(${b.missing.slice(0, 4).map((m) => m.name).join(", ")}${b.missing.length > 4 ? " 외" : ""}), 이대로 확정할까요?`;
  return "";
}

// 확정(서버 액션에서 부름). 규칙을 통과하지 못하면 바꾸지 않는다.
export async function confirmStructured(orgId: string, diagnosticId: string, o: { acceptMissing?: boolean; hiddenSignals?: string[] } = {}): Promise<{ ok: true } | { ok: false; error: string; blockers?: ConfirmBlockers }> {
  const d = await db.diagnostic.findFirst({ where: { id: diagnosticId, orgId }, include: { scores: true } });
  if (!d || !d.instrument || d.legacy) return { ok: false, error: "구조화 진단이 아닙니다." };
  const b = confirmBlockers(d.instrument, d.scores, !!o.acceptMissing);
  if (!b.canConfirm) return { ok: false, error: blockerMessage(b), blockers: b };
  const valid = new Set(computeSignals(d.instrument, d.scores.map((s) => ({ ...s, bandConfirmed: true }))).map((s) => s.key));
  await db.$transaction([
    db.diagnosticScore.updateMany({ where: { diagnosticId: d.id, orgId, bandComputed: { not: null } }, data: { bandConfirmed: true } }),
    // 값 없는 자리 줄(빠진 척도)은 확인한 것으로 남긴다(리더 조회에서는 빠짐).
    db.diagnosticScore.updateMany({ where: { diagnosticId: d.id, orgId, value: null, valueText: null }, data: { resolved: true } }),
    db.diagnostic.update({ where: { id: d.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), hiddenSignals: (o.hiddenSignals ?? []).filter((k) => valid.has(k)) } }),
  ]);
  if (d.fileId) await purgeDiagnosticFiles({ orgId, fileId: d.fileId });
  return { ok: true };
}

/* ---------- 조회 ---------- */
// 응답 수가 회사 기준(minRaters) 미만인 평정자 집단은 가린다. 본인은 가리지 않는다.
// 상사(manager)는 결정 5: 리더에게는 보이고, HR에게는 확정 전 확인 표에서만 보인다.
export function maskRow<T extends { raterGroup: string; raterCount: number | null; value: number | null; valueText: string | null }>(r: T, minRaters: number, viewer: "leader" | "hr_review" | "hr_after"): T & { hidden: boolean } {
  const exempt = r.raterGroup === "self" || r.raterGroup === "norm" || (r.raterGroup === "manager" && viewer !== "hr_after");
  const below = !exempt && r.raterCount != null && r.raterCount < minRaters;
  const managerHidden = r.raterGroup === "manager" && viewer === "hr_after";
  return below || managerHidden ? { ...r, value: null, valueText: null, hidden: true } : { ...r, hidden: false };
}

const scoreOrder = { orderBy: [{ order: "asc" as const }, { createdAt: "asc" as const }] };

export type LeaderDiag = Awaited<ReturnType<typeof leaderDiagnostics>>[number];

// 리더 쪽 조회: 확정된 진단만. 다른 진단으로 대신된 이전 방식 진단은 뺀다. 값 없는 줄은 빼고, 응답 수 미달 집단은 가린다.
export async function leaderDiagnostics(orgId: string, leaderId: string) {
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { minRaters: true } });
  const min = org?.minRaters ?? 3;
  const ds = await db.diagnostic.findMany({
    where: { orgId, leaderId, status: "CONFIRMED" },
    include: { scores: scoreOrder },
    orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
  });
  const replaced = new Set(ds.map((d) => d.replacesId).filter(Boolean));
  return ds.filter((d) => !(d.legacy && replaced.has(d.id))).map((d) => {
    const scores = d.scores.filter((s) => s.value != null || s.valueText).map((s) => maskRow(s, min, "leader"));
    const signals: Signal[] = d.legacy || !d.instrument ? [] : computeSignals(d.instrument, scores as SignalRow[], d.hiddenSignals);
    return {
      id: d.id, name: d.name, takenOn: d.takenOn, kind: d.kind, instrument: d.instrument, legacy: d.legacy, norm: d.norm, confirmedAt: d.confirmedAt,
      instrumentName: d.instrument ? getInstrument(d.instrument).displayName : "",
      // 이전 방식(줄글) 요약은 legacy일 때만 채운다.
      legacySummary: d.legacy ? { strengths: d.strengths, devAreas: d.devAreas, risks: d.risks, detail: d.detail } : null,
      scores: scores.map(({ id, scaleKey, scaleLabel, parentScaleKey, dim, scoreType, subtype, value, valueText, min: lo, max, raterGroup, raterCount, bandPrinted, bandComputed, bandConfirmed, norm, evidencePage, hidden }) =>
        ({ id, scaleKey, scaleLabel, parentScaleKey, dim, scoreType, subtype, value, valueText, min: lo, max, raterGroup, raterCount, band: bandPrinted ?? (bandConfirmed ? bandComputed : null), bandSource: bandPrinted ? "printed" as const : bandComputed && bandConfirmed ? "computed" as const : null, norm, evidencePage, hidden })),
      signals,
    };
  });
}

// HR 확인 화면용: 진단 한 건 + 점수 줄 + 확정 규칙 + 주목 항목 미리보기 + 원본 보관 여부.
export async function hrDiagnostic(orgId: string, diagnosticId: string) {
  const d = await db.diagnostic.findFirst({
    where: { id: diagnosticId, orgId },
    include: { scores: scoreOrder, leader: { select: { id: true, name: true } }, file: { select: { id: true, fileName: true, expiresAt: true } } },
  });
  if (!d) return null;
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { minRaters: true } });
  const viewer = d.status === "CONFIRMED" ? "hr_after" : "hr_review";
  const scores = d.scores.map((s) => maskRow(s, org?.minRaters ?? 3, viewer));
  const structured = !!d.instrument && !d.legacy;
  return {
    ...d, scores,
    instrumentName: d.instrument ? getInstrument(d.instrument).displayName : "",
    blockers: structured ? confirmBlockers(d.instrument, d.scores) : null,
    signalsPreview: structured ? computeSignals(d.instrument, d.scores.map((s) => ({ ...s, bandConfirmed: true })), []) : [],
    original: d.file && d.file.expiresAt > new Date() ? { fileId: d.file.id, fileName: d.file.fileName, expiresAt: d.file.expiresAt } : null,
  };
}

// HR 대시보드 "결과지를 다시 올리면 척도별 점수로 바뀝니다" 목록: 아직 대신되지 않은 이전 방식 진단.
export async function legacyDiagnostics(orgId: string) {
  const ds = await db.diagnostic.findMany({ where: { orgId, legacy: true }, select: { id: true, name: true, takenOn: true, leaderId: true, leader: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
  const repl = await db.diagnostic.findMany({ where: { orgId, status: "CONFIRMED", replacesId: { in: ds.map((d) => d.id) } }, select: { replacesId: true } });
  const done = new Set(repl.map((r) => r.replacesId));
  return ds.filter((d) => !done.has(d.id)).map((d) => ({ id: d.id, name: d.name, takenOn: d.takenOn, leaderId: d.leaderId, leaderName: d.leader.name }));
}

/* ---------- 사내 360: 앱 설문·엑셀 일괄 집계를 점수 줄로 ---------- */
// 마이그레이션 20261209110000_structured_diagnostics의 SQL과 같은 규칙. 설문 마감·엑셀 반영 때 진단을 만든 직후 부른다.
export async function writeInhouse360FromLeaderScores(orgId: string, diagnosticId: string) {
  const d = await db.diagnostic.findFirst({ where: { id: diagnosticId, orgId }, select: { id: true, kind: true, leaderId: true, refId: true } });
  if (!d || !d.refId || (d.kind !== "SURVEY" && d.kind !== "BULK")) return 0;
  const ls = await db.leaderScore.findMany({ where: { orgId, leaderId: d.leaderId, refId: d.refId } });
  const dims = Object.keys(DIMS);
  const rows: Prisma.DiagnosticScoreCreateManyInput[] = [];
  for (const s of ls) {
    const base = { orgId, diagnosticId: d.id, scaleKey: s.dim, scaleLabel: DIMS[s.dim as keyof typeof DIMS] ?? s.dim, dim: s.dim, scoreType: "rating", min: 1, max: 5, evidenceLocator: d.kind === "SURVEY" ? "앱 설문 집계" : "엑셀 일괄 집계", evidenceReadFrom: "printed_number", confidence: "high", confidenceReasons: [], resolved: true, origin: "system" };
    const o = (dims.indexOf(s.dim) < 0 ? 9 : dims.indexOf(s.dim)) * 2;
    if (s.self != null) rows.push({ ...base, order: o, value: s.self, raterGroup: "self", raterCount: 1 });
    if (s.others != null) rows.push({ ...base, order: o + 1, value: s.others, raterGroup: d.kind === "SURVEY" ? "direct_reports" : "all_others", raterCount: s.raters > 0 ? s.raters : null });
  }
  await db.$transaction([
    db.diagnosticScore.deleteMany({ where: { diagnosticId: d.id, orgId } }),
    db.diagnosticScore.createMany({ data: rows }),
    db.diagnostic.update({ where: { id: d.id }, data: { instrument: "inhouse_360", detectedBy: "auto" } }),
  ]);
  return rows.length;
}
