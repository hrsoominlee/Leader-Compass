// AI 결과지 추출(진단 종류 감지 → 스키마별 척도 표). 기획서 5-1.
//
// 흐름
// 1. 입력: PDF는 Anthropic document 블록, 엑셀·CSV·텍스트는 글자로 보낸다.
// 2. 감지: HR이 고른 진단 종류(instrumentHint) > 글자 감지(detectInstruments, 글자 파일만) > AI 판단. 묶음 보고서는 진단별로 나눈다.
// 3. AI에 스키마 카탈로그(척도 키·결과지 이름·하위척도)를 주고 척도마다 값·점수 유형·인쇄 구간·근거(쪽, 위치, 읽은 방식)·신뢰도를 JSON으로 받는다.
// 4. 검증(parseExtraction, 순수 함수): 문장처럼 보이는 칸은 버림(결과지 문장 미복제), 척도 키·이름 불일치, 같은 척도 두 값 충돌,
//    하위척도 개수 불일치 → 신뢰도 낮음. 범위·구간·응답 수·그래프 읽기 검사는 저장 때 diag-scores.ts normalizeScore가 다시 한다.
// - 저장: createStructuredDiagnostics(orgId, leaderId, result.diagnostics, { fileName, fileId }) — 빠진 척도는 거기서 값 없는 줄로 깐다.
// - AI가 없거나 실패하면 null. 화면은 진단 종류를 고르게 하고 createEmptyStructured로 빈 표를 연다(E5).
import type Anthropic from "@anthropic-ai/sdk";
import type { ExtractedDiagnostic, ScoreInput } from "./diag-scores";
import { aiJsonLong, aiReady } from "./ai";
import { parseFile } from "./importer";
import { EXTRACT_SYSTEM, extractAsk, extractCatalog } from "./coach";
import { detectInstruments, getInstrument, GENERIC, INSTRUMENTS, isRaterGroup, isScoreType, matchScale, parentOfSubscale, scalesOf } from "./instruments";

export type { ExtractedDiagnostic, ScoreInput } from "./diag-scores";

export type ExtractOptions = {
  instrumentHint?: string | null; // HR이 고른 스키마 키(있으면 감지보다 우선)
  nameHint?: string | null; // HR이 적은 진단 이름
};

export type ExtractResult = {
  diagnostics: ExtractedDiagnostic[]; // 결과지 한 장에서 나온 진단(호건 묶음이면 HPI·HDS·MVPI 3건)
  pageCount: number | null;
  warnings: string[]; // 사람이 읽을 안내(예: "스캔 쪽 2쪽에서 글자를 읽지 못함")
};

// 생각(adaptive thinking) 토큰도 max_tokens 안에서 센다. 척도 60줄 안팎 × 줄당 약 120토큰 + 생각 여유.
export const EXTRACT_MAX_TOKENS = 32000;
const TEXT_LIMIT = 80000;

// PDF 쪽 수(파일 구조의 /Type /Page 개수). 압축된 객체 스트림이면 못 셀 수 있어 null.
export function pdfPageCount(buf: ArrayBuffer): number | null {
  const s = Buffer.from(buf).toString("latin1");
  const n = (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  return n > 0 ? n : null;
}

async function fileText(fileName: string, buf: ArrayBuffer) {
  if (/\.(xlsx|csv)$/i.test(fileName)) {
    const rows = await parseFile(fileName, buf);
    return rows.slice(0, 400).map((r) => Object.entries(r).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" | ")).join("\n");
  }
  return new TextDecoder("utf-8").decode(buf);
}

export async function extractStructured(fileName: string, buf: ArrayBuffer, opts: ExtractOptions = {}): Promise<ExtractResult | null> {
  if (!aiReady() || !buf.byteLength) return null;
  const isPdf = /\.pdf$/i.test(fileName);
  const hint = opts.instrumentHint && INSTRUMENTS.some((i) => i.key === opts.instrumentHint) ? opts.instrumentHint : null;
  const content: Anthropic.ContentBlockParam[] = [];
  let detected: string[] = [];
  if (isPdf) {
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(buf).toString("base64") } });
  } else {
    const text = await fileText(fileName, buf);
    detected = detectInstruments(text).map((d) => d.key);
    content.push({ type: "text", text: `결과지 내용(${fileName})\n${text.slice(0, TEXT_LIMIT)}` });
  }
  content.push({ type: "text", text: extractAsk({ catalog: extractCatalog(), hint, hintName: opts.nameHint, detected, fileName }) });
  const raw = await aiJsonLong<unknown>(EXTRACT_SYSTEM, content, EXTRACT_MAX_TOKENS);
  if (!raw) return null;
  return parseExtraction(raw, { hint, detected, pageCount: isPdf ? pdfPageCount(buf) : null, nameHint: opts.nameHint ?? null });
}

/* ---------- AI 답 검증(순수 함수, scripts/structured-check.ts에서도 확인) ---------- */
type RawScore = Record<string, unknown>;
type RawDiag = { instrumentKey?: unknown; name?: unknown; takenOn?: unknown; norm?: unknown; reportEdition?: unknown; scores?: unknown };

const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const numOf = (v: unknown) => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return null;
};
// 결과지 문장을 옮긴 칸인지: 길거나, 문장 끝맺음이 있거나, 어절이 많다. 척도 이름·구간·위치 칸에 쓴다.
export function looksLikeSentence(s: string, maxWords = 7) {
  const t = s.trim();
  if (t.length > 60) return true;
  if (/(니다|어요|에요|습니다|한다|된다|있다|없다|이다)[.!?]?$/.test(t)) return true;
  if (/[.!?]\s+\S/.test(t)) return true;
  return t.split(/\s+/).length > maxWords;
}
const AI_REASONS = ["chart_reading", "label_fuzzy", "conflict", "scan_image", "subscale_sum"];
const READ_FROM = ["printed_number", "chart_reading", "text"] as const;

export function parseExtraction(raw: unknown, ctx: { hint?: string | null; detected?: string[]; pageCount?: number | null; nameHint?: string | null } = {}): ExtractResult | null {
  const r = raw as { diagnostics?: unknown; warnings?: unknown };
  if (!r || !Array.isArray(r.diagnostics)) return null;
  const warnings: string[] = Array.isArray(r.warnings) ? r.warnings.map((w) => str(w, 120)).filter((w): w is string => !!w && !looksLikeSentence(w, 25)).slice(0, 8) : [];
  const known = (k: unknown) => (typeof k === "string" && INSTRUMENTS.some((i) => i.key === k) ? k : GENERIC);

  // 같은 진단 키로 나뉜 항목은 합친다(generic은 이름이 다르면 따로 둔다).
  const merged: { key: string; d: RawDiag; scores: RawScore[] }[] = [];
  for (const d of r.diagnostics as RawDiag[]) {
    if (!d || typeof d !== "object") continue;
    const key = known(d.instrumentKey);
    const scores = Array.isArray(d.scores) ? (d.scores as RawScore[]).filter((x) => x && typeof x === "object") : [];
    const same = merged.find((m) => m.key === key && (key !== GENERIC || str(m.d.name, 80) === str(d.name, 80)));
    if (same) same.scores.push(...scores);
    else merged.push({ key, d, scores });
  }
  if (!merged.length) return null;

  // HR 힌트: 같은 키가 있으면 그 항목을 HR 지정으로, 없으면 첫 항목(또는 generic 항목)을 힌트 키로 바꾼다.
  const hrIdx = ctx.hint ? (merged.findIndex((m) => m.key === ctx.hint) + 1 || (merged.findIndex((m) => m.key === GENERIC) + 1) || 1) - 1 : -1;
  if (hrIdx >= 0 && ctx.hint) {
    const dup = merged.findIndex((m, i) => i !== hrIdx && m.key === ctx.hint);
    if (dup < 0) merged[hrIdx].key = ctx.hint;
  }

  const diagnostics: ExtractedDiagnostic[] = [];
  for (const [idx, m] of merged.entries()) {
    const key = m.key;
    const ins = getInstrument(key);
    const closed = scalesOf(key).length > 0;
    const isMulti = ins.family === "multi_rater";
    const rows: ScoreInput[] = [];
    let dropped = 0;
    for (const x of m.scores) {
      const label = str(x.scaleLabel, 80);
      if (!label || looksLikeSentence(label, 6)) { dropped++; continue; }
      const reasons = new Set((Array.isArray(x.reasons) ? x.reasons : []).filter((c): c is string => typeof c === "string" && AI_REASONS.includes(c)));
      let scaleKey = str(x.scaleKey, 60);
      let parent = str(x.parentScaleKey, 60);
      if (closed) {
        if (parent && !scalesOf(key).some((s) => s.key === parent)) parent = parentOfSubscale(key, label);
        if (!parent) {
          const byLabel = matchScale(key, label);
          const keyOk = scaleKey && scalesOf(key).some((s) => s.key === scaleKey);
          // 척도 이름과 키가 서로 다른 척도를 가리키면 이름을 따르고 신뢰도 낮음
          if (byLabel && keyOk && byLabel.scale.key !== scaleKey) reasons.add("label_fuzzy");
          if (byLabel) scaleKey = byLabel.scale.key;
          else if (!keyOk) { scaleKey = null; const p = parentOfSubscale(key, label); if (p) parent = p; }
        } else scaleKey = null;
      } else if (scaleKey && !/^[a-z0-9_]+$/.test(scaleKey)) scaleKey = null;

      let scoreType = typeof x.scoreType === "string" && isScoreType(x.scoreType) ? x.scoreType : null;
      const schemaType = closed ? (parent ? ins.subscaleScoreType : scalesOf(key).find((s) => s.key === scaleKey)?.scoreType) : ins.scaleScoreType;
      let low = x.confidence === "low";
      if (!scoreType) { scoreType = schemaType ?? "raw_score"; low = true; }

      const valueText = str(x.valueText, 40);
      const value = numOf(x.value);
      if (valueText && looksLikeSentence(valueText, 4)) { dropped++; continue; }
      if (value == null && !valueText) { dropped++; continue; } // 결과지에 없는 척도는 저장 때 빈 줄로 깐다
      let raterGroup = typeof x.raterGroup === "string" && isRaterGroup(x.raterGroup) ? x.raterGroup : null;
      if (!raterGroup) { raterGroup = isMulti ? "others" : "self"; if (isMulti) low = true; }
      const bandRaw = str(x.bandPrinted, 40);
      const bandPrinted = bandRaw && !looksLikeSentence(bandRaw, 4) ? bandRaw : null;
      const locRaw = str(x.locator, 60) ?? "";
      const readFrom = READ_FROM.find((v) => v === x.readFrom) ?? null;
      if (readFrom === "chart_reading") reasons.add("chart_reading");
      const noteRaw = str(x.reasonNote, 40);
      rows.push({
        scaleKey, scaleLabel: label, parentScaleKey: parent, scoreType, value, valueText,
        min: numOf(x.min), max: numOf(x.max), raterGroup, raterCount: numOf(x.raterCount), bandPrinted,
        evidence: { page: numOf(x.page), locator: looksLikeSentence(locRaw, 8) ? "" : locRaw, readFrom },
        confidence: low || reasons.size ? "low" : x.confidence === "medium" ? "medium" : "high",
        confidenceReasons: [...reasons],
        note: noteRaw && (low || reasons.size) && !looksLikeSentence(noteRaw, 8) ? noteRaw : null,
      });
    }

    // 같은 척도·집단이 두 번: 값이 같으면 하나만, 다르면 둘 다 충돌(conflict)
    const out: ScoreInput[] = [];
    const id = (s: ScoreInput) => `${s.parentScaleKey ?? ""}|${s.scaleKey ?? s.scaleLabel.toLowerCase()}|${s.raterGroup}`;
    for (const s of rows) {
      const prev = out.find((o) => id(o) === id(s));
      if (!prev) { out.push(s); continue; }
      if (prev.value === s.value && prev.valueText === s.valueText) continue;
      for (const t of [prev, s]) { t.confidence = "low"; t.confidenceReasons = [...new Set([...(t.confidenceReasons ?? []), "conflict"])]; }
      out.push(s);
    }
    // 하위척도 개수가 스키마와 다르면 subscale_sum
    if (closed) {
      for (const sc of scalesOf(key)) {
        const subs = out.filter((s) => s.parentScaleKey === sc.key && s.raterGroup === "self");
        if (subs.length && sc.subscales?.length && subs.length !== sc.subscales.length) {
          for (const t of subs) { t.confidence = "low"; t.confidenceReasons = [...new Set([...(t.confidenceReasons ?? []), "subscale_sum"])]; }
        }
      }
    }
    const missing = scalesOf(key).filter((s) => !out.some((o) => o.scaleKey === s.key && !o.parentScaleKey));
    if (missing.length) warnings.push(`${ins.displayName}: 결과지에서 찾지 못한 척도 ${missing.length}개(${missing.map((s) => s.name).join(", ")})`);
    if (dropped) warnings.push(`${ins.displayName}: 척도 이름이나 값으로 볼 수 없는 줄 ${dropped}개를 뺐습니다.`);

    const nameRaw = str(m.d.name, 80);
    const takenOn = str(m.d.takenOn, 10);
    diagnostics.push({
      instrumentKey: key,
      detectedBy: idx === hrIdx ? "hr" : "auto",
      name: (nameRaw && !looksLikeSentence(nameRaw, 10) ? nameRaw : null) ?? (idx === hrIdx && ctx.nameHint ? ctx.nameHint.slice(0, 80) : ins.displayName),
      takenOn: takenOn && /^\d{4}-(0[1-9]|1[0-2])$/.test(takenOn) ? takenOn : null,
      norm: (() => { const n = str(m.d.norm, 60); return n && !looksLikeSentence(n, 5) ? n : null; })(),
      reportEdition: (() => { const n = str(m.d.reportEdition, 60); return n && !looksLikeSentence(n, 6) ? n : null; })(),
      pageCount: ctx.pageCount ?? null,
      scores: out,
    });
  }
  if (ctx.detected?.length) {
    const got = new Set(diagnostics.map((d) => d.instrumentKey));
    const miss = ctx.detected.filter((k) => k !== "inhouse_360" && !got.has(k));
    if (miss.length) warnings.push(`글자에서 감지했지만 표로 옮기지 못한 진단: ${miss.map((k) => getInstrument(k).displayName).join(", ")}`);
  }
  return { diagnostics, pageCount: ctx.pageCount ?? null, warnings };
}
