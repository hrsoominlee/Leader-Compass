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
    stripText: diags.flatMap((d) => [d.name, d.takenOn ?? ""]).filter(Boolean),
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

function splitSentences(line: string) {
  return line.split(/(?<=[.!?。])\s+/).filter((x) => x.trim());
}

function checkSentence(s: string, f: CitationFacts): string[] {
  const reasons: string[] = [];
  const received = (key: string, w: string) => f.instruments.includes(key) || f.diagNames.some((n) => word(w).test(n));
  for (const { key, words } of INSTRUMENT_WORDS) {
    const hit = words.find((w) => word(w).test(s));
    if (hit && !received(key, hit)) reasons.push(`받지 않은 진단: ${hit}`);
  }
  // 이름·시기 안의 숫자("2026 사내 360", "2026-03")는 숫자 검사에서 뺀다.
  let t = s;
  for (const x of [...f.stripText, ...f.scaleLabels].sort((a, b) => b.length - a.length)) if (x) t = t.split(x).join(" ");
  for (const { words } of INSTRUMENT_WORDS) for (const w of words) t = t.replace(new RegExp(esc(w), "gi"), " ");
  t = t.replace(/\b(19|20)\d{2}([-./]\d{1,2})?\b/g, " ");
  const contextual = f.scaleLabels.some((l) => l && s.includes(l)) || f.diagNames.some((n) => n && s.includes(n)) || INSTRUMENT_WORDS.some(({ words }) => words.some((w) => word(w).test(s)));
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
      const ok = items.filter((x) => x === "JD" || x === "없음" || facts.diagNames.includes(x));
      const bad = items.filter((x) => !ok.includes(x));
      if (bad.length) violations.push({ sentence: line.trim(), reasons: bad.map((b) => `받지 않은 근거: ${b}`) });
      out.push(`근거: ${ok.join(", ") || "없음"}`);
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
