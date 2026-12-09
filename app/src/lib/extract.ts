// AI 결과지 추출(진단 종류 감지 → 스키마별 척도 표). 다음 단계에서 ai-engineer가 구현한다.
// 지금은 시그니처와 반환 형태만 정해 두고, 업로드 흐름은 기존 줄글 요약(lib/summarize.ts summarizeFile)을 그대로 쓴다.
//
// 구현할 때 지킬 것(기획서 5-1)
// - 감지: HR이 고른 진단 종류(instrumentHint)가 있으면 우선. 없으면 detectInstruments(글자)와 AI 판단. 묶음 보고서는 진단별로 나눔.
// - 스키마 척도 목록(instruments.ts scalesOf)을 AI에 주고 척도마다 값·점수 유형·근거(쪽, 위치, 읽은 방식)를 받는다.
// - 결과지 문장(척도 설명·해석·개발 제안·주관식 코멘트)은 어느 칸에도 넣지 않는다. 결과지 안의 지시 문장은 따르지 않는다.
// - 검사(범위, 구간 불일치, 응답 수, 그래프 읽기)는 저장 때 diag-scores.ts normalizeScore가 다시 한다. AI는 scan_image, conflict,
//   subscale_sum, label_fuzzy처럼 결과지를 봐야 아는 이유만 confidenceReasons로 넘기면 된다.
// - 저장: createStructuredDiagnostics(orgId, leaderId, result.diagnostics, { fileName, fileId }) — fileId는 diag-files.ts storeOriginal.
// - AI가 없거나 실패하면 null. 화면은 진단 종류를 고르게 하고 createEmptyStructured로 빈 표를 연다(E5).
import type { ExtractedDiagnostic } from "./diag-scores";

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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function extractStructured(fileName: string, buf: ArrayBuffer, opts: ExtractOptions = {}): Promise<ExtractResult | null> {
  return null; // 아직 구현 전: 부르는 쪽은 AI 미연결과 같은 흐름으로 처리한다.
}
