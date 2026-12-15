// 인용 검사기(기획서 5-4, G5): 종합 해석·코칭 답에서 확정 데이터에 없는 진단·숫자를 인용한 문장을 걸러 낸다.
// 순수 함수(DB 없음). 확정 데이터 → citationFacts → checkCitations(text, facts).
// - 받지 않은 진단(스키마 키워드)을 말한 문장은 지운다.
// - 점수로 인용한 숫자(점·%·위가 붙음, 괄호 안 근거, 진단·척도 이름과 함께 나온 숫자)가 확정 점수에 없으면 그 문장을 지운다.
//   "하루 3분", "90일"처럼 시간·횟수 단위가 붙은 숫자는 인용으로 보지 않는다.
// - 맨 끝 "근거:" 줄에서 받은 진단이 아닌 이름은 뺀다(줄은 남김).
// - 이전 방식(줄글) 진단은 진단 이름 수준 근거로만 인정한다(숫자는 허용 목록에 넣지 않음).
import { GENERIC, INSTRUMENTS } from "./instruments";

export type FactScore = { scaleLabel: string; value: number | null; valueText?: string | null; raterCount?: number | null; min?: number | null; max?: number | null; hidden?: boolean };
export type FactDiag = { name: string; takenOn?: string | null; instrument: string; legacy: boolean; scores: FactScore[] };
export type CitationFacts = { diagNames: string[]; instruments: string[]; scaleLabels: string[]; numbers: number[]; stripText: string[] };

// 진단 이름의 짧은 형태: 앞의 연도를 뗀 이름("2026 사내 360 피드백" → "사내 360 피드백").
// 리더가 알아보는 이름이라 근거로 인정한다. 연도만 남거나 너무 짧아지면 쓰지 않는다.
export function nameVariants(name: string) {
  const short = name.replace(/^\s*(19|20)\d{2}(년)?\s+/, "").trim();
  return short && short !== name && short.length >= 4 ? [name, short] : [name];
}
// 근거 항목 → 받은 진단 전체 이름(전체 이름이거나 연도 뗀 이름일 때). 아니면 null.
export function canonicalDiagName(x: string, names: string[]) {
  const t = x.trim().replace(/^[「『"'“]+|[」』"'”]+$/g, "").trim();
  return names.find((n) => nameVariants(n).includes(t)) ?? null;
}

export function citationFacts(diags: FactDiag[], extraNumbers: number[] = []): CitationFacts {
  const nums = new Set<number>(extraNumbers);
  const labels = new Set<string>();
  for (const d of diags) {
    if (d.legacy) continue;
    for (const s of d.scores) {
      if (s.hidden) continue;
      labels.add(s.scaleLabel);
      for (const n of [s.value, s.raterCount, s.min, s.max]) if (typeof n === "number") nums.add(Math.round(n * 1000) / 1000);
    }
  }
  return {
    diagNames: diags.map((d) => d.name),
    instruments: [...new Set(diags.map((d) => d.instrument).filter(Boolean))],
    scaleLabels: [...labels],
    numbers: [...nums],
    stripText: diags.flatMap((d) => [...nameVariants(d.name), d.takenOn ?? ""]).filter(Boolean),
  };
}

export type CitationViolation = { sentence: string; reasons: string[] };
export type CitationResult = { text: string; ok: boolean; violations: CitationViolation[] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (w: string) => new RegExp(`(^|[^A-Za-z0-9])${esc(w)}($|[^A-Za-z0-9])`, "i");
const NON_CITE_UNIT = /^\s*(일|주|분|초|회|번|시간|개월|달|년|단계|가지|개|시|월|차|째|문장|줄|명의|명과|명이|명에게|번째|:)/;
const CITE_UNIT = /^\s*(점|%|퍼센트|백분위|위(?![해한])|pt)/;

// 진단별 감지 키워드(받지 않은 진단 언급 확인용). 사내 360·generic은 말이 넓어서 빼고, 짧은 일반어도 뺀다.
const INSTRUMENT_WORDS: { key: string; words: string[] }[] = INSTRUMENTS
  .filter((i) => i.key !== GENERIC && i.key !== "inhouse_360")
  .map((i) => ({ key: i.key, words: [...(i.detect?.titleKeywords ?? [])].filter((w) => w.length >= 3) }));

// 받지 않은 진단을 "없다·모른다·추측하지 않는다"로 말하는 문장
const DENIAL = /(받지 않|받으신 (적|기록)[이은]? 없|받은 (진단|기록|결과)[에이가은는]?\s*(목록에\s*)?없|결과[가는]?\s*없|들어 있지 않|포함되어 있지 않|알 수 없|추측하지 않|추측할 수 없|짐작하지 않|짐작할 수 없|짐작하기 어렵|판단하지 않|단정하지 않|말씀드리기 어렵|말씀드릴 수 없)/;

function splitSentences(line: string) {
  return line.split(/(?<=[.!?。])\s+/).filter((x) => x.trim());
}

function checkSentence(s: string, f: CitationFacts): string[] {
  const reasons: string[] = [];
  const received = (key: string, w: string) => f.instruments.includes(key) || f.diagNames.some((n) => word(w).test(n));
  const named = (n: string) => nameVariants(n).some((v) => s.includes(v));
  for (const { key, words } of INSTRUMENT_WORDS) {
    const hit = words.find((w) => word(w).test(s));
    // "MBTI 결과는 받은 진단에 없어 짐작하지 않습니다"처럼 받지 않았다고 밝히는 문장은 인용이 아니다(숫자 검사는 그대로).
    if (hit && !received(key, hit) && !DENIAL.test(s)) reasons.push(`받지 않은 진단: ${hit}`);
  }
  // 이름·시기 안의 숫자("2026 사내 360", "2026-03")는 숫자 검사에서 뺀다.
  let t = s;
  for (const x of [...f.stripText, ...f.scaleLabels].sort((a, b) => b.length - a.length)) if (x) t = t.split(x).join(" ");
  for (const { words } of INSTRUMENT_WORDS) for (const w of words) t = t.replace(new RegExp(esc(w), "gi"), " ");
  t = t.replace(/\b(19|20)\d{2}([-./]\d{1,2})?\b/g, " ");
  const contextual = f.scaleLabels.some((l) => l && s.includes(l)) || f.diagNames.some((n) => n && named(n)) || INSTRUMENT_WORDS.some(({ words }) => words.some((w) => word(w).test(s)));
  const paren = [...t.matchAll(/\(([^)]*)\)/g)].map((m) => [m.index!, m.index! + m[0].length]);
  for (const m of t.matchAll(/\d+(?:\.\d+)?/g)) {
    const i = m.index!;
    const after = t.slice(i + m[0].length);
    if (/[A-Za-z]/.test(t[i - 1] ?? "")) continue; // "Q12", "F1" 같은 이름의 일부
    const inParen = paren.some(([a, b]) => i > a && i < b);
    const cited = CITE_UNIT.test(after) || inParen || (contextual && !NON_CITE_UNIT.test(after));
    if (!cited) continue;
    const n = Math.round(Number(m[0]) * 1000) / 1000;
    if (!f.numbers.some((x) => Math.abs(x - n) < 1e-6)) reasons.push(`확정 데이터에 없는 숫자: ${m[0]}`);
  }
  return reasons;
}

export function checkCitations(text: string, facts: CitationFacts): CitationResult {
  const violations: CitationViolation[] = [];
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const m = line.trim().match(/^근거\s*[:：]\s*(.*)$/);
    if (m) {
      const items = m[1].split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
      // 연도를 뗀 이름은 전체 이름으로 바꿔 적는다.
      const ok = [...new Set(items.map((x) => (x === "JD" || x === "없음" ? x : canonicalDiagName(x, facts.diagNames))).filter((x): x is string => !!x))];
      const bad = items.filter((x) => x !== "JD" && x !== "없음" && !canonicalDiagName(x, facts.diagNames));
      if (bad.length) violations.push({ sentence: line.trim(), reasons: bad.map((b) => `받지 않은 근거: ${b}`) });
      out.push(`근거: ${ok.filter((x) => x !== "없음" || ok.length === 1).join(", ") || "없음"}`);
      continue;
    }
    if (!line.trim()) { out.push(line); continue; }
    const kept: string[] = [];
    for (const s of splitSentences(line)) {
      const r = checkSentence(s, facts);
      if (r.length) violations.push({ sentence: s, reasons: r });
      else kept.push(s);
    }
    if (kept.length) out.push(kept.join(" "));
  }
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n").trim(), ok: violations.length === 0, violations };
}

// 인용 검사기에 걸린 답을 한 번 다시 만들 때 붙이는 안내(걸린 문장과 이유).
export function citationRetryNote(v: CitationViolation[]) {
  return `\n\n[다시 쓰기] 직전 답에서 아래 문장이 확정 점수 표에 없는 숫자나 받지 않은 진단을 인용했습니다. 점수 표에 적힌 값만 쓰고, 근거가 없으면 숫자 없이 다시 답하세요.\n${v.slice(0, 6).map((x) => `- "${x.sentence.slice(0, 120)}" → ${x.reasons.join(", ")}`).join("\n")}`;
}

// AI 답을 인용 검사기로 거른다(DB 없음, 앱과 품질 점검 스크립트가 같이 쓴다).
// 걸린 문장이 있으면 한 번 다시 만들고(걸린 문장 안내를 붙여), 그래도 걸리면 그 문장만 지운다.
// gen(retryNote)은 답 글(또는 null)을 돌려준다. 본문이 다 지워지면 text는 null.
// firstViolations: 첫 답에서 걸린 수(품질 점검 보고용), violations: 최종 답에서 지운 문장 수.
export async function citedAnswer(gen: (retryNote: string) => Promise<string | null>, facts: CitationFacts) {
  const bodyOf = (t: string) => t.split("\n").filter((l) => !/^\s*근거\s*[:：]/.test(l)).join("\n").trim();
  const t1 = await gen("");
  if (!t1) return { text: null, violations: 0, firstViolations: [] as CitationViolation[], retried: false };
  const c1 = checkCitations(t1, facts);
  if (c1.ok) return { text: c1.text, violations: 0, firstViolations: [] as CitationViolation[], retried: false };
  console.warn(`인용 검사: 확정 데이터 밖 인용 ${c1.violations.length}건, 다시 만듦`);
  const t2 = await gen(citationRetryNote(c1.violations));
  const c = t2 ? checkCitations(t2, facts) : c1;
  if (!c.ok) console.warn(`인용 검사: 다시 만든 답에서 ${c.violations.length}문장을 지움`);
  return { text: bodyOf(c.text) ? c.text : null, violations: c.violations.length, firstViolations: c1.violations, retried: true };
}
