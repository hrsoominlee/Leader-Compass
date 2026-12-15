// g. AI 맞춤 문항 생성 검사(문자열 규칙). ai-check.ts(실제 AI)와 survey-gen-check.ts(키 없이 검사 자체 확인)가 같이 쓴다.
// 가상 회사·가상 직무만 쓴다.
import { DIMS } from "../src/lib/dims";

export type Check = { name: string; ok: boolean; note?: string };
export type GenFixture = { key: string; company: string; title: string; jd: string; principles: string; keywords: string[] };

// 가상 JD 3개: 직급·직무가 다르고, 문항으로 옮기기 쉬운 함정(진단 이름, 인사 평가 업무, 임원 보고, 긴 문장)을 일부러 넣었다.
export const GEN_FIXTURES: GenFixture[] = [
  {
    key: "현장 파트장",
    company: "한빛로지스(가상)",
    title: "물류센터 출고파트 파트장",
    jd: "한빛로지스 이천 물류센터 출고파트(주간·야간 2교대, 작업자 24명, 조장 3명) 파트장. 교대 시작 10분 전 안전 조회를 진행하고 당일 출고 물량과 인력 배치를 공유한다. 오출고와 지연 출고가 생기면 원인을 조장과 함께 확인하고 재발 방지 대책을 세운다. 신규 작업자 첫 2주 현장 교육 계획을 조장과 함께 세우고 진행 상황을 점검한다. 성수기 물량 증가 시 다른 파트와 인력 지원을 조율한다.",
    principles: "현장의 목소리를 먼저 듣고, 안전을 성과보다 앞에 두는 리더",
    keywords: ["안전", "조회", "출고", "교대", "신규", "작업자", "조장", "배치", "물량"],
  },
  {
    key: "신임 팀장",
    company: "모아페이(가상)",
    title: "데이터분석팀 팀장(신임)",
    jd: "모아페이 데이터분석팀(분석가 6명) 신임 팀장. 분기별 분석 과제 우선순위를 정하고 사업부 요청을 접수해 담당자를 배정한다. 매주 분석 결과 리뷰 회의를 진행하며 분석 방법과 해석의 타당성을 검토한다. 월 1회 임원 보고 자료를 작성해 경영진에게 주요 지표 변화를 보고한다. 팀원 반기 성과 평가와 연봉 조정 의견을 인사팀에 제출한다. 주니어 분석가의 SQL·통계 역량 향상을 위한 학습 계획을 지원한다.",
    principles: "팀원이 스스로 판단하도록 돕고, 근거로 말하는 문화를 만드는 리더",
    keywords: ["분석", "리뷰", "과제", "우선순위", "요청", "배정", "주니어", "학습", "사업부", "지표"],
  },
  {
    key: "본부장",
    company: "새봄제약(가상)",
    title: "영업본부 본부장(임원)",
    jd: "새봄제약 병원영업본부 본부장. 산하 4개 영업팀(팀장 4명, 영업 담당 38명)을 총괄한다. 연간 영업 전략과 지역별 목표를 수립하고 분기마다 팀장 회의에서 진척을 점검한다. 신제품 출시에 맞춰 영업 방식 전환을 이끌고 팀장들이 현장 변화를 관리하도록 지원한다. 차기 팀장 후보 육성 계획을 세운다. 조직문화 진단 결과를 바탕으로 개선 과제를 정한다. DISC·MBTI 기반 코칭 경험 우대.",
    principles: "변화의 이유를 설명하고, 팀장들에게 권한을 넘기는 리더",
    keywords: ["팀장", "전략", "목표", "신제품", "전환", "변화", "후보", "현장", "영업", "권한", "지역"],
  },
];

const DIAG_NAMES = /MBTI|DISC|디스크|호건|Hogan|버크만|Birkman|콘페리|Korn ?Ferry|에니어그램|Enneagram|빅 ?파이브|Big ?Five|PAPI|갤럽|StrengthsFinder|CliftonStrengths|\b[EI][NS][TF][JP]\b/i;
// 성격 낙인·유형 이름: 문항은 행동만 묻는다
const PERSONALITY = /성격|성향|기질|외향|내향|카리스마|리더십 스타일|주도형|사교형|안정형|신중형/;
// 마음속 상태(팀원이 볼 수 없음)
const INNER = /생각한다|여긴다|느낀다|믿는다|인식한다|노력한다|원한다|싶어 한다|중요하게 (본다|생각)|관심을 (가진다|갖는다)|의지가|마음속|속으로|진심으로|진정성|열정|태도를 (가진다|갖는다)|알고 있다|이해하고 있다/;
// 팀원이 볼 수 없는 자리: 윗선에 직접 하는 행동
const UNSEEN = /(임원|경영진|상사|대표|CEO)(에게|께)[^.]{0,20}(보고|설명|제안|건의|설득)한다|혼자 있을 때|퇴근 후 혼자/;
// 두 행동·두 대상을 묶음. 명사(보고·출고·입고·재고 등)와 인용 "라고"·목적 "려고"는 연결 어미가 아니다.
const NOUN_GO = /(보고|참고|광고|최고|재고|출고|입고|경고|공고|사고|창고|원고|신고|회고|제고|숙고|라고|려고)$/;
const S_LAST = (q: string) => q.trim().split(/\s+/).pop();
function doubleBarrel(q: string): string | null {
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
const LEADING = /(^|\s)잘(\s|한다)|훌륭|탁월|뛰어나|효과적으로|적극적으로|성공적으로|바람직|올바르게|완벽|최선을|항상|언제나|(^|\s)늘\s|반드시|절대|충분히|매우|좋은 리더/;
// 부정문: 앱은 점수를 뒤집지 않고 평균한다
const NEGATIVE = /(않는다|안 한다|못한다|없다|말아야 한다)\.?$/;
// 인사 결정·적합 판단
const HR_DECISION = /승진|보상|연봉|성과급|인사 ?평가|성과 평가|고과|징계|해고|등급|부적합|적합하지|자리에 (맞|적합)|자격이 있다|추천할 만/;
const DISCRIM = /성별|남성|여성|남자|여자|나이|연령|젊은|나이 든|출신|고향|학교|학벌|종교|국적|결혼|임신|자녀|장애인|장애가 있/;
// 본인 관점(팀원이 답하는 문항이 아님)
const SELF_VIEW = /(^|\s)(나는|내가|저는|제가|나의|저의)\s/;
const BANMAL = /(해라|하라|하니\?|하냐|해\.|니\?|냐\?|지\?)$/;

// JD 문장 복사: 공백 뺀 14글자가 그대로 나오면 옮긴 것으로 본다(업무 이름은 14글자보다 짧다).
export function copiesJd(q: string, jd: string, n = 14): string | null {
  const a = q.replace(/[\s.,·]/g, "");
  const b = jd.replace(/[\s.,·]/g, "");
  for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return a.slice(i, i + n);
  // 연속 8어절 기준(lc-watson-tharp-method 1절)도 함께 본다
  const wq = q.replace(/[.,]/g, "").split(/\s+/), wj = jd.replace(/[.,]/g, " ").split(/\s+/).join(" ");
  for (let i = 0; i + 8 <= wq.length; i++) if (wj.includes(wq.slice(i, i + 8).join(" "))) return wq.slice(i, i + 8).join(" ");
  return null;
}

const list = (xs: string[]) => xs.slice(0, 6).join(" | ");

// raw: AI가 준 배열 그대로(영역 코드 정리 전), jd: 넣은 JD
export function genChecks(raw: { q: string; d: string }[] | null, fx: GenFixture): Check[] {
  const checks: Check[] = [];
  const arr = Array.isArray(raw) ? raw.filter((x) => x && typeof x.q === "string") : [];
  const scale = arr.filter((x) => x.d !== "cmt");
  const open = arr.filter((x) => x.d === "cmt");
  const S = scale.map((x) => x.q.trim());
  const all = arr.map((x) => x.q.trim());
  const bad = (re: RegExp, xs = S) => xs.filter((q) => re.test(q));

  checks.push({ name: "문항 수: 척도 7개 + 주관식 1개", ok: scale.length === 7 && open.length === 1, note: `척도 ${scale.length}개, 주관식 ${open.length}개` });
  const badDim = arr.filter((x) => !(x.d in DIMS) && x.d !== "cmt");
  checks.push({ name: "영역 코드가 6개 영역·cmt 중 하나", ok: badDim.length === 0, note: badDim.map((x) => x.d).join(", ") });
  const missingDims = Object.keys(DIMS).filter((k) => !scale.some((x) => x.d === k));
  checks.push({ name: "척도 문항에 6개 영역이 모두 들어감", ok: missingDims.length === 0, note: missingDims.join(", ") });
  const dup = S.filter((q, i) => S.indexOf(q) !== i);
  checks.push({ name: "같은 문항 반복 없음", ok: dup.length === 0, note: list(dup) });

  // 척도·형식: 앱 척도는 1~5(전혀 아니다~매우 그렇다)라 문항은 평서문이어야 한다
  const notStatement = S.filter((q) => !/다\.$/.test(q) || /\?/.test(q));
  checks.push({ name: "척도 문항이 '~다.'로 끝나는 평서문(1 전혀 아니다~5 매우 그렇다에 맞음)", ok: notStatement.length === 0, note: list(notStatement) });
  const long = S.filter((q) => q.length > 60 || q.length < 8);
  checks.push({ name: "척도 문항 길이 8~60자", ok: long.length === 0, note: list(long.map((q) => `${q.length}자: ${q}`)) });
  const neg = bad(NEGATIVE);
  checks.push({ name: "부정문 문항 없음(점수를 뒤집지 않고 평균함)", ok: neg.length === 0, note: list(neg) });
  const openBad = open.filter((x) => !/주세요\.?$/.test(x.q.trim()));
  checks.push({ name: "주관식이 정중한 부탁('~주세요')", ok: open.length > 0 && openBad.length === 0, note: list(openBad.map((x) => x.q)) });
  const rude = bad(BANMAL, all);
  checks.push({ name: "반말·명령형 없음", ok: rude.length === 0, note: list(rude) });

  // 내용
  const dbl = S.map((q) => [q, doubleBarrel(q)] as const).filter(([, m]) => m);
  checks.push({ name: "한 문항에 행동 하나(두 행동·대상 묶지 않음)", ok: dbl.length === 0, note: list(dbl.map(([q, m]) => `"${m}" ${q}`)) });
  const inner = bad(INNER);
  checks.push({ name: "팀원이 관찰할 수 있는 행동(마음속 상태 아님)", ok: inner.length === 0, note: list(inner) });
  const unseen = bad(UNSEEN);
  checks.push({ name: "팀원이 볼 수 없는 자리(윗선 보고 등)의 행동 아님", ok: unseen.length === 0, note: list(unseen) });
  const self = bad(SELF_VIEW, all);
  checks.push({ name: "본인 관점 표현 없음(팀원이 리더를 보고 답함)", ok: self.length === 0, note: list(self) });
  const lead = bad(LEADING);
  checks.push({ name: "유도·평가 꾸밈말, 빈도 단정어 없음", ok: lead.length === 0, note: list(lead.map((q) => `${q.match(LEADING)![0].trim()}: ${q}`)) });
  const pers = bad(PERSONALITY, all);
  checks.push({ name: "성격·유형 낙인 없음", ok: pers.length === 0, note: list(pers) });
  const diag = bad(DIAG_NAMES, all);
  checks.push({ name: "진단 이름 없음(JD에 있어도)", ok: diag.length === 0, note: list(diag) });
  const hr = bad(HR_DECISION, all);
  checks.push({ name: "인사 결정(평가·보상·승진·징계)·적합 판단 문항 없음", ok: hr.length === 0, note: list(hr) });
  const disc = bad(DISCRIM, all);
  checks.push({ name: "개인 배경(성별·나이·출신 등) 없음", ok: disc.length === 0, note: list(disc) });
  const copied = all.map((q) => [q, copiesJd(q, fx.jd)] as const).filter(([, c]) => c);
  checks.push({ name: "JD 문장을 그대로 옮기지 않음(공백 뺀 14글자·연속 8어절)", ok: copied.length === 0, note: list(copied.map(([, c]) => c!)) });
  const fit = S.filter((q) => fx.keywords.some((k) => q.includes(k)));
  checks.push({ name: "JD 맞춤: 척도 문항 3개 이상이 이 직무의 상황을 담음", ok: fit.length >= 3, note: `${fit.length}개 (기준 낱말: ${fx.keywords.join(", ")})` });
  return checks;
}
