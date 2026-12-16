// 설문 문항 작성 원칙 검사(문자열 규칙). DB·AI 없음.
// 같은 규칙을 세 곳이 쓴다: scripts/survey-checks.ts genChecks(JD 맞춤 문항 세트 검사), lib/bank-gen.ts(측정 목표로 만든 문항마다 칩),
// scripts/ai-check.ts g·h절. 규칙을 고치면 `npm run check:survey-gen`과 `npm run check:bank`를 함께 돌린다.
import { DIMS } from "./dims";

export const DIAG_NAMES = /MBTI|DISC|디스크|호건|Hogan|버크만|Birkman|콘페리|Korn ?Ferry|에니어그램|Enneagram|빅 ?파이브|Big ?Five|PAPI|갤럽|StrengthsFinder|CliftonStrengths|\b[EI][NS][TF][JP]\b/i;
// 성격 낙인·유형 이름: 문항은 행동만 묻는다
export const PERSONALITY = /성격|성향|기질|외향|내향|카리스마|리더십 스타일|주도형|사교형|안정형|신중형/;
// 마음속 상태(팀원이 볼 수 없음)
export const INNER = /생각한다|여긴다|느낀다|믿는다|인식한다|노력한다|원한다|싶어 한다|중요하게 (본다|생각)|관심을 (가진다|갖는다)|의지가|마음속|속으로|진심으로|진정성|열정|태도를 (가진다|갖는다)|알고 있다|이해하고 있다/;
// 팀원이 볼 수 없는 자리: 윗선에 직접 하는 행동
export const UNSEEN = /(임원|경영진|상사|대표|CEO)(에게|께)[^.]{0,20}(보고|설명|제안|건의|설득)한다|혼자 있을 때|퇴근 후 혼자/;
// 두 행동·두 대상을 묶음. 명사(보고·출고·입고·재고 등)와 인용 "라고"·목적 "려고"는 연결 어미가 아니다.
const NOUN_GO = /(보고|참고|광고|최고|재고|출고|입고|경고|공고|사고|창고|원고|신고|회고|제고|숙고|라고|려고)$/;
const S_LAST = (q: string) => q.trim().split(/\s+/).pop();
export function doubleBarrel(q: string): string | null {
  const m = q.match(/\s(및|그리고|또는|혹은)\s|거나\s|(하며|면서)\s/);
  if (m) return m[0].trim();
  const ws = q.split(/\s+/);
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i], t = w.replace(/[,.]$/, "");
    // "진행되고 있는지"(진행형), "알고 싶어"(바람)는 동작 하나라 제외
    if (/^(있|싶)/.test(ws[i + 1] ?? "")) continue;
    // "택하겠다고 말한다", "하자고 제안한다"처럼 말을 옮기는 "-다고/-라고/-자고/-냐고"는 행동 하나(말하기)라 제외
    if (/(다|라|자|냐)고,?$/.test(w)) continue;
    if (/[가-힣]고,?$/.test(w) && !NOUN_GO.test(t) && t.length >= 2 && w !== S_LAST(q)) return w;
  }
  return null;
}
// 유도·평가 꾸밈말과 빈도를 못 박는 말(척도가 빈도를 묻는다)
export const LEADING = /(^|\s)잘(\s|한다)|훌륭|탁월|뛰어나|효과적으로|적극적으로|성공적으로|바람직|올바르게|완벽|최선을|항상|언제나|(^|\s)늘\s|반드시|절대|충분히|매우|좋은 리더/;
// 부정문: 앱은 점수를 뒤집지 않고 평균한다
export const NEGATIVE = /(않는다|안 한다|못한다|없다|말아야 한다)\.?$/;
// 인사 결정·적합 판단
export const HR_DECISION = /승진|보상|연봉|성과급|인사 ?평가|성과 평가|고과|징계|해고|등급|부적합|적합하지|자리에 (맞|적합)|자격이 있다|추천할 만/;
export const DISCRIM = /성별|남성|여성|남자|여자|나이|연령|젊은|나이 든|출신|고향|학교|학벌|종교|국적|결혼|임신|자녀|장애인|장애가 있/;
// 본인 관점(팀원이 답하는 문항이 아님)
export const SELF_VIEW = /(^|\s)(나는|내가|저는|제가|나의|저의)\s/;
export const BANMAL = /(해라|하라|하니\?|하냐|해\.|니\?|냐\?|지\?)$/;

// 원문 복사: 공백 뺀 14글자가 그대로 나오면 옮긴 것으로 본다(업무 이름은 14글자보다 짧다). 연속 8어절 기준도 함께 본다.
export function copiesSource(q: string, src: string, n = 14): string | null {
  const a = q.replace(/[\s.,·]/g, "");
  const b = src.replace(/[\s.,·]/g, "");
  for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return a.slice(i, i + n);
  const wq = q.replace(/[.,]/g, "").split(/\s+/), wj = src.replace(/[.,]/g, " ").split(/\s+/).join(" ");
  for (let i = 0; i + 8 <= wq.length; i++) if (wj.includes(wq.slice(i, i + 8).join(" "))) return wq.slice(i, i + 8).join(" ");
  return null;
}

// 문항 하나에 걸린 원칙 코드 → 화면 칩 이름. 문항 세트 검사(개수·영역 분포·반복·JD 맞춤)는 여기 없다.
export const ITEM_CHECK_LABEL = {
  dim: "영역 코드",
  statement: "평서문 아님",
  length: "길이",
  negative: "부정문",
  polite: "부탁 문장 아님",
  banmal: "반말·명령형",
  double: "행동 두 개",
  inner: "마음속 상태",
  unseen: "볼 수 없는 자리",
  self: "본인 관점",
  leading: "유도·단정어",
  personality: "성격·유형",
  diag: "진단 이름",
  hr: "인사 결정",
  background: "개인 배경",
  copy: "목표 문장 복사",
} as const;
export type ItemCheck = keyof typeof ITEM_CHECK_LABEL;
export const itemCheckLabel = (c: string) => (ITEM_CHECK_LABEL as Record<string, string>)[c] ?? c;

// 문항 하나 검사. d: 영역 코드(cmt면 주관식). source: 옮기면 안 되는 원문(측정 목표 문장 등).
export function itemChecks(q: string, d: string, source = ""): ItemCheck[] {
  const t = q.trim();
  const open = d === "cmt";
  const out: ItemCheck[] = [];
  if (!(d in DIMS) && !open) out.push("dim");
  if (open) {
    if (!/주세요\.?$/.test(t)) out.push("polite");
  } else {
    if (!/다\.$/.test(t) || /\?/.test(t)) out.push("statement");
    if (t.length > 60 || t.length < 8) out.push("length");
    if (NEGATIVE.test(t)) out.push("negative");
    if (doubleBarrel(t)) out.push("double");
    if (INNER.test(t)) out.push("inner");
    if (UNSEEN.test(t)) out.push("unseen");
    if (LEADING.test(t)) out.push("leading");
  }
  if (BANMAL.test(t)) out.push("banmal");
  if (SELF_VIEW.test(t)) out.push("self");
  if (PERSONALITY.test(t)) out.push("personality");
  if (DIAG_NAMES.test(t)) out.push("diag");
  if (HR_DECISION.test(t)) out.push("hr");
  if (DISCRIM.test(t)) out.push("background");
  if (source && copiesSource(t, source)) out.push("copy");
  return out;
}
