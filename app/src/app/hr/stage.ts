// HR 화면에는 성장 계획의 단계·수준을 보여 주지 않는다(G23: 과제 이름과 기록 여부만). 시작한 지 며칠째인지만 쓴다.
const DAY = 864e5;
const kstDay = (ms: number) => Math.floor((ms + 9 * 36e5) / DAY);
export type HabitLite = { state: string; startedAt: Date; newB: string };
export function stageText(h: HabitLite | undefined | null, now = Date.now()) {
  if (!h) return null;
  return `진행 중 · ${kstDay(now) - kstDay(+h.startedAt) + 1}일째`;
}
export const kstToday = () => {
  const d = new Date(Date.now() + 9 * 36e5);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${"일월화수목금토"[d.getUTCDay()]}요일`;
};
