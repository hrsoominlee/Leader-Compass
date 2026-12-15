// 확정된 구조화 진단을 AI 문맥(종합 해석·코칭)에 넣을 글로 바꾼다(순수 함수). 프롬프트 연결은 ai-engineer가 한다.
// 줄글 요약 대신 점수 표와 주목 항목을 준다. 가린 집단(응답 수 미달)은 넣지 않는다. 이전 방식 요약은 표시를 붙인다.
import type { LeaderDiag } from "./diag-scores";
import { RATER_GROUPS, SCORE_TYPES, type ScoreTypeKey } from "./instruments";
import { SIGNAL_LABEL } from "./diag-signals";
import { citationFacts, type FactDiag } from "./citations";

const v = (s: LeaderDiag["scores"][number]) => (s.value != null ? String(Math.round(s.value * 100) / 100) : s.valueText ?? "");

export function structuredDiagText(ds: LeaderDiag[]) {
  if (!ds.length) return "받은 진단: 없음";
  // 근거 괄호·근거 줄에 쓸 이름을 맨 위에 그대로 준다(모델이 "2026 사내 360 피드백"을 "사내 360 피드백"으로 줄이지 않게).
  const names = `근거에 쓸 진단 이름(한 줄에 하나, 글자 그대로)\n${ds.map((d) => `- ${d.name}`).join("\n")}`;
  return "받은 진단(HR 확인 완료)\n" + names + "\n\n" + ds.map((d) => {
    const head = `[${d.name}${d.takenOn ? ` · ${d.takenOn}` : ""}]`;
    if (d.legacy && d.legacySummary) {
      const l = d.legacySummary;
      return [`${head} 이전 방식 요약(숫자 근거 없음)`, l.strengths.length ? `강점: ${l.strengths.join("; ")}` : "", l.devAreas.length ? `개발 영역: ${l.devAreas.join("; ")}` : "", l.risks.length ? `리스크: ${l.risks.join("; ")}` : "", l.detail ? `주요 내용: ${l.detail}` : ""].filter(Boolean).join("\n");
    }
    const rows = d.scores.filter((s) => !s.hidden && !s.parentScaleKey).map((s) => {
      const range = s.min != null && s.max != null ? ` (${s.min}~${s.max})` : "";
      const grp = s.raterGroup !== "self" ? ` ${RATER_GROUPS[s.raterGroup] ?? s.raterGroup}${s.raterCount ? ` ${s.raterCount}명` : ""}` : "";
      const band = s.band ? ` [${s.band}${s.bandSource === "computed" ? ", 일반 기준 계산" : ""}]` : "";
      return `- ${s.scaleLabel}${grp}: ${v(s)}${range} ${SCORE_TYPES[s.scoreType as ScoreTypeKey]?.label ?? s.scoreType}${band}`;
    });
    const sig = d.signals.map((x) => `- ${SIGNAL_LABEL[x.category]}: ${x.evidence}`);
    return [`${head} ${d.instrumentName}${d.norm ? ` · 규준 ${d.norm}` : ""}`, ...rows, sig.length ? "주목 항목(결과지 구분 기준)" : "", ...sig].filter(Boolean).join("\n");
  }).join("\n\n");
}

// 인용 검사기 입력(확정 데이터). 가린 집단은 hidden으로 빠지고, 이전 방식 진단은 이름만 인정된다.
export function factDiags(ds: LeaderDiag[]): FactDiag[] {
  return ds.map((d) => ({
    name: d.name, takenOn: d.takenOn, instrument: d.instrument ?? "", legacy: d.legacy,
    scores: d.scores.map((s) => ({ scaleLabel: s.scaleLabel, value: s.value, valueText: s.valueText, raterCount: s.raterCount, min: s.min, max: s.max, hidden: s.hidden })),
  }));
}
export const factsOf = (ds: LeaderDiag[]) => citationFacts(factDiags(ds));
