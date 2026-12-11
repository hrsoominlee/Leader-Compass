// 성장 계획 화면 표시 도우미(DB 없음). 계산은 growth-rules.ts, 여기서는 글자와 칸 모양만 만든다.
import * as R from "./growth-rules";

export const STEP_NAMES = ["목표 정하기", "관찰하기", "패턴 찾기", "계획 세우기", "자기 계약", "실행·기록", "재발 대비", "유지·종료"];

type SitPlan = { level1Sits: string[]; level2Sits: string[] };
export const levelSits = (p: SitPlan, lv: number | null) => (lv === 3 || lv == null ? "모든 상황" : lv === 2 ? [...p.level1Sits, ...p.level2Sits].join(", ") || "수준 1 상황" : p.level1Sits.join(", ") || "수준 1 상황");
export const goalValue = (g: { kind: string; value: number } | null | undefined) => (!g ? "–" : g.kind === "pct" ? `${g.value}%` : `${g.value}번`);
export const md = (ms: number) => { const k = new Date(ms + R.KST); return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`; };
export const mdw = (ms: number) => `${md(ms)}(${"일월화수목금토"[R.kstDow(ms)]})`;
export const dateOfDay = (startedAt: Date, day: number) => R.dayStartMs(startedAt, day);

export type LogLike = { day: number; done: number; miss: number; none: boolean };
// 달력 칸 하나: 일 기록은 했어요/못 했어요/상황 없음/빔, 횟수 기록은 "했어요/판정 장면"
export function cellOf(l: LogLike | undefined, day: number, today: number, mode: string, obs: boolean) {
  const cls = ["cell"]; let text: string | null = null; let label = "기록 없음";
  if (l && (l.done > 0 || l.miss > 0 || l.none)) {
    if (mode === "count" && (l.done > 0 || l.miss > 0)) { cls.push("ct"); if (l.done === 0) cls.push("zero"); text = `${l.done}/${l.done + l.miss}`; label = `했어요 ${l.done}번, 판정 장면 ${l.done + l.miss}번`; }
    else if (l.done > 0) { cls.push("done"); label = obs ? "새 행동이 나왔어요" : "했어요"; }
    else if (l.miss > 0) { cls.push("miss"); label = obs ? "예전처럼 했어요" : "못 했어요"; }
    else { cls.push("na"); label = "상황 없었어요"; }
  } else if (day > today) { cls.push("future"); label = "아직 오지 않은 날"; }
  if (day === today) cls.push("is-today");
  return { cls: cls.join(" "), text, label };
}

// 새 행동 칸 힌트(막지 않음): "잘하기, 노력하기, 소통하기"처럼 행동이 보이지 않는 말만 있을 때. growth.ts vagueHint와 같은 규칙(그쪽은 DB를 불러 화면 쪽에서 못 씀).
export const vagueHintUi = (s: string) => {
  const t = s.trim();
  return !!t && (/^(더\s*)?(잘\s*하기|노력\s*하기|소통\s*하기|잘하기|노력하기|소통하기|신경\s*쓰기|열심히\s*하기)\.?$/.test(t) || t.split(/[,\s]+/).every((w) => /^(잘|노력|소통|신경|열심히)/.test(w)));
};
export const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];
