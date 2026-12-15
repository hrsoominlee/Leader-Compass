// 주목 항목: 결과지가 스스로 구분을 준 경우만 규칙으로 뽑는다(기획서 5-5). 해석을 더하지 않는다.
// - HDS: 인쇄 구간(또는 HR이 확인한 계산 구간)이 High Risk인 척도 → 압박 상황 주의
// - 사내 360: 타인 평균 상위 2개(강점), 하위 2개(개발 영역, 영역 간 차이 0.3 이상일 때), 본인 − 타인 0.8 이상(인식 차이)
// - CliftonStrengths: 1~5위 테마(강점)
// - 그 밖의 진단(HPI, MVPI, MBTI, DiSC, Birkman, 기타): 없음. 점수 표만 보인다.
// 순수 함수(DB 없음). 입력 점수 줄은 확정된 것이어야 하고, 가림(응답 수 미달) 처리 뒤의 줄을 넣는다.
import { bandSignal, getInstrument } from "./instruments";

export type SignalRow = {
  scaleKey: string | null;
  scaleLabel: string;
  parentScaleKey: string | null;
  scoreType: string;
  value: number | null;
  valueText?: string | null;
  raterGroup: string;
  raterCount: number | null;
  bandPrinted: string | null;
  bandComputed: string | null;
  bandConfirmed: boolean;
  dim?: string | null;
  hidden?: boolean; // 응답 수 미달로 가림
};

export type SignalCategory = "pressure_watch" | "strength" | "development" | "perception_gap";
export const SIGNAL_LABEL: Record<SignalCategory, string> = {
  pressure_watch: "압박 상황 주의",
  strength: "강점",
  development: "개발 영역",
  perception_gap: "인식 차이",
};

export type Signal = {
  key: string; // 진단 안에서 고유(HR이 뺄 때 Diagnostic.hiddenSignals에 저장)
  category: SignalCategory;
  scaleKey: string | null;
  scaleLabel: string;
  dim: string | null;
  evidence: string; // 근거 숫자(예: "Bold 92 · High Risk", "경청·소통 팀원 2.9 (6명)")
  numbers: number[]; // 근거에 쓴 숫자(인용 검사기 허용 목록에 들어감)
  bandSource?: "printed" | "computed";
};

export const signalKey = (category: string, scale: string) => `${category}:${scale}`;

// 360에서 "타인" 기준 집단: 팀원(direct_reports)이 있으면 팀원, 없으면 본인 제외 전체(all_others).
export const OTHERS_PRIORITY = ["direct_reports", "all_others"];
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const GROUP_KO: Record<string, string> = { direct_reports: "팀원", all_others: "타인", self: "본인" };

export function computeSignals(instrumentKey: string, rows: SignalRow[], hidden: string[] = []): Signal[] {
  const ins = getInstrument(instrumentKey);
  const out: Signal[] = [];
  const primary = rows.filter((r) => !r.parentScaleKey && !r.hidden);

  const bs = bandSignal(instrumentKey);
  if (bs) {
    for (const r of primary) {
      const band = r.bandPrinted ?? (r.bandConfirmed ? r.bandComputed : null);
      if (band !== bs.band || r.value == null) continue;
      out.push({
        key: signalKey(bs.category, r.scaleKey ?? r.scaleLabel), category: bs.category as SignalCategory,
        scaleKey: r.scaleKey, scaleLabel: r.scaleLabel, dim: r.dim ?? null,
        evidence: `${r.scaleLabel} ${fmt(r.value)} · ${band}${r.bandPrinted ? "" : " (일반 기준으로 계산)"}`,
        numbers: [r.value], bandSource: r.bandPrinted ? "printed" : "computed",
      });
    }
  }

  if (ins.family === "multi_rater") {
    const group = OTHERS_PRIORITY.find((g) => primary.some((r) => r.raterGroup === g && r.value != null));
    if (group) {
      const scale = (r: SignalRow) => r.scaleKey ?? r.scaleLabel;
      const others = primary.filter((r) => r.raterGroup === group && r.value != null).sort((a, b) => b.value! - a.value!);
      const self = new Map(primary.filter((r) => r.raterGroup === "self" && r.value != null).map((r) => [scale(r), r.value!]));
      const who = GROUP_KO[group];
      const ev = (r: SignalRow) => `${r.scaleLabel} ${who} ${fmt(r.value!)}${r.raterCount ? ` (${r.raterCount}명)` : ""}`;
      const push = (category: SignalCategory, r: SignalRow, evidence: string, numbers: number[]) =>
        out.push({ key: signalKey(category, scale(r)), category, scaleKey: r.scaleKey, scaleLabel: r.scaleLabel, dim: r.dim ?? null, evidence, numbers });
      // 영역 간 차이가 거의 없으면(0.3 미만) 강점·개발 영역을 나누지 않는다(기존 summaryFromScores 규칙).
      const flat = others.length < 2 || others[0].value! - others[others.length - 1].value! < 0.3;
      const lowest = others[others.length - 1]?.value ?? 0;
      const hi = flat ? [] : others.slice(0, 2).filter((r) => r.value! > lowest);
      const lo = flat ? [] : others.slice(-2).reverse().filter((r) => !hi.includes(r));
      for (const r of hi) push("strength", r, ev(r), [r.value!]);
      for (const r of lo) push("development", r, ev(r), [r.value!]);
      const gaps = others
        .filter((r) => self.has(scale(r)) && self.get(scale(r))! - r.value! >= 0.8 - 1e-9)
        .sort((a, b) => (self.get(scale(b))! - b.value!) - (self.get(scale(a))! - a.value!))
        .slice(0, 2);
      for (const r of gaps) {
        const sv = self.get(scale(r))!;
        push("perception_gap", r, `${r.scaleLabel} 본인 ${fmt(sv)} / ${who} ${fmt(r.value!)}`, [sv, r.value!]);
      }
    }
  }

  if (instrumentKey === "clifton_strengths") {
    for (const r of primary.filter((x) => x.scoreType === "rank" && x.value != null && x.value <= 5).sort((a, b) => a.value! - b.value!)) {
      out.push({ key: signalKey("strength", r.scaleKey ?? r.scaleLabel), category: "strength", scaleKey: r.scaleKey, scaleLabel: r.scaleLabel, dim: null, evidence: `${r.scaleLabel} ${fmt(r.value!)}위`, numbers: [r.value!] });
    }
  }

  return out.filter((s) => !hidden.includes(s.key));
}
