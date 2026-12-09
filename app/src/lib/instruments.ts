// 진단 종류별 스키마(척도 목록, 점수 유형, 공개 구간 기준). 데이터는 diagnostic-schemas.json(docs/specs에서 복사)에 있고,
// 새 진단은 JSON에 항목을 추가하는 것으로 늘린다. 이 파일은 DB를 쓰지 않는 순수 함수만 둔다(단위 확인·AI 점검 스크립트도 쓴다).
import raw from "./diagnostic-schemas.json";

export type ScoreTypeKey = "percentile" | "raw_count" | "raw_score" | "standard" | "rating" | "rank" | "type_letter" | "category" | "percent" | "position";
export type ScoreTypeDef = { label: string; valueKind: "number" | "integer" | "text"; defaultRange?: [number, number]; note?: string };
export type BandDef = { id: string; appliesTo: "primary" | "subscale"; ranges: [number, number, string][]; source?: string; note?: string; signal?: { minBand: string; category: string } };
export type ScaleDef = { key: string; name: string; koLabel?: string; scoreType: ScoreTypeKey; subscales?: string[]; aliases?: string[] };
export type Instrument = {
  key: string;
  displayName: string;
  publisher?: string;
  family: string;
  detect?: { titleKeywords?: string[]; publisherKeywords?: string[]; minScaleMatches?: number };
  scales: ScaleDef[] | null;
  scalesOpen?: boolean;
  expectedScaleCount?: number;
  scaleScoreType?: ScoreTypeKey;
  subscaleScoreType?: ScoreTypeKey;
  ratingRange?: [number, number] | string | null;
  rankRange?: [number, number];
  domains?: unknown;
  raterGroups?: string[];
  bands?: BandDef[];
};
export type LowReason = "chart_reading" | "out_of_range" | "label_fuzzy" | "conflict" | "band_mismatch" | "subscale_sum" | "scan_image" | "missing_expected" | "rater_count_missing";

type Raw = { schemaVersion: string; scoreTypes: Record<string, ScoreTypeDef>; raterGroups: Record<string, string>; lowConfidenceRules: { code: string; rule: string }[]; instruments: Instrument[] };
const S = raw as unknown as Raw;

export const SCHEMA_VERSION = S.schemaVersion;
export const SCORE_TYPES = S.scoreTypes as Record<ScoreTypeKey, ScoreTypeDef>;
export const RATER_GROUPS = S.raterGroups;
export const LOW_REASONS = Object.fromEntries(S.lowConfidenceRules.map((r) => [r.code, r.rule])) as Record<LowReason, string>;
export const INSTRUMENTS = S.instruments;
export const GENERIC = "generic";
// MVP 1단계에서 전용 스키마로 받는 진단(나머지는 스키마가 있어도 표시만 하고, 추출은 generic과 같은 검사만 한다).
export const MVP_INSTRUMENTS = ["hogan_hpi", "hogan_hds", "hogan_mvpi", "inhouse_360", GENERIC];

export const isScoreType = (t: string): t is ScoreTypeKey => t in SCORE_TYPES;
export const isRaterGroup = (g: string) => g in RATER_GROUPS;
export function getInstrument(key: string): Instrument {
  return INSTRUMENTS.find((i) => i.key === key) ?? INSTRUMENTS.find((i) => i.key === GENERIC)!;
}
export const instrumentName = (key: string) => getInstrument(key).displayName;
export const scalesOf = (key: string) => getInstrument(key).scales ?? [];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");

// 결과지 척도 이름 → 스키마 척도. 정확히(대소문자·기호 무시) 맞으면 exact, 한국어 임시 이름·별칭이면 alias.
export function matchScale(instrumentKey: string, label: string): { scale: ScaleDef; how: "exact" | "alias" } | null {
  const n = norm(label);
  if (!n) return null;
  for (const sc of scalesOf(instrumentKey)) {
    if (norm(sc.name) === n || norm(sc.key) === n) return { scale: sc, how: "exact" };
  }
  for (const sc of scalesOf(instrumentKey)) {
    if ([sc.koLabel ?? "", ...(sc.aliases ?? [])].some((a) => a && norm(a) === n)) return { scale: sc, how: "alias" };
  }
  return null;
}

// 하위척도 이름 → 상위 척도 키
export function parentOfSubscale(instrumentKey: string, label: string): string | null {
  const n = norm(label);
  for (const sc of scalesOf(instrumentKey)) if ((sc.subscales ?? []).some((x) => norm(x) === n)) return sc.key;
  return null;
}

// 점수 유형의 기본 범위(값 검사용). 순위는 rankRange, 평정은 줄의 min·max를 쓴다.
export function defaultRange(instrumentKey: string, scoreType: string): [number, number] | null {
  const ins = getInstrument(instrumentKey);
  if (scoreType === "rank" && ins.rankRange) return ins.rankRange;
  if (scoreType === "rating" && Array.isArray(ins.ratingRange)) return ins.ratingRange;
  return SCORE_TYPES[scoreType as ScoreTypeKey]?.defaultRange ?? null;
}

// 공개 구간 기준으로 계산한 구간(주척도만). 기준이 없으면 null.
export function computeBand(instrumentKey: string, scaleKey: string | null, value: number | null, isSubscale: boolean): { band: string; bandId: string } | null {
  if (value == null || !scaleKey) return null;
  const ins = getInstrument(instrumentKey);
  if (!scalesOf(instrumentKey).some((s) => s.key === scaleKey)) return null;
  const b = (ins.bands ?? []).find((x) => x.appliesTo === (isSubscale ? "subscale" : "primary"));
  if (!b) return null;
  const r = b.ranges.find(([lo, hi]) => value >= lo && value <= hi + 0.999);
  return r ? { band: r[2], bandId: b.id } : null;
}

// 주목 항목 규칙(스키마 bands[].signal). 예: HDS High Risk → pressure_watch
export function bandSignal(instrumentKey: string): { band: string; category: string } | null {
  const b = (getInstrument(instrumentKey).bands ?? []).find((x) => x.signal);
  return b?.signal ? { band: b.signal.minBand, category: b.signal.category } : null;
}

// 진단 종류 감지(키워드 기반). 결과지 글자(PDF 글자 추출본, 엑셀 행 등)에서 제목·발행사·척도 이름 일치 개수로 고른다.
// 한 결과지에 여러 진단이 있으면(호건 묶음) 여러 개를 돌려준다. AI 추출(lib/extract.ts)이 힌트로 쓰고, AI가 없을 때도 쓴다.
export function detectInstruments(text: string): { key: string; score: number; scaleMatches: number }[] {
  const t = text.toLowerCase();
  const has = (w: string) => {
    const re = new RegExp(`(^|[^a-z0-9])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    return re.test(t);
  };
  const out: { key: string; score: number; scaleMatches: number }[] = [];
  for (const ins of INSTRUMENTS) {
    if (!ins.detect || ins.key === GENERIC) continue;
    const title = (ins.detect.titleKeywords ?? []).filter(has).length;
    const pub = (ins.detect.publisherKeywords ?? []).filter(has).length;
    const scaleMatches = scalesOf(ins.key).filter((s) => has(s.name)).length;
    const min = ins.detect.minScaleMatches ?? 0;
    // 제목이 있으면서 척도 이름이 기준 이상 맞아야 한다. 척도 목록이 없는 진단(열린 척도)은 제목만 본다.
    const ok = title > 0 && (min === 0 || scaleMatches >= min);
    if (ok) out.push({ key: ins.key, score: title * 10 + pub * 3 + scaleMatches, scaleMatches });
  }
  // 사내 360은 키워드("360", "다면")가 넓어서, 전용 스키마가 하나라도 잡히면 뺀다.
  const specific = out.filter((x) => x.key !== "inhouse_360");
  return (specific.length ? specific : out).sort((a, b) => b.score - a.score);
}
