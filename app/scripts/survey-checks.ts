// g. AI 맞춤 문항 생성 검사(문자열 규칙). ai-check.ts(실제 AI)와 survey-gen-check.ts(키 없이 검사 자체 확인)가 같이 쓴다.
// 가상 회사·가상 직무만 쓴다.
import { DIMS } from "../src/lib/dims";
import type { GoalGenResult } from "../src/lib/bank-gen";
import { BANMAL, DIAG_NAMES, DISCRIM, HR_DECISION, INNER, LEADING, NEGATIVE, PERSONALITY, SELF_VIEW, UNSEEN, copiesSource, doubleBarrel, itemCheckLabel, itemChecks } from "../src/lib/item-checks";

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

// 문항 하나 규칙(정규식·묶음·복사)은 앱도 쓰므로 src/lib/item-checks.ts에 있다(측정 목표 AI 문항 칩).
export const copiesJd = (q: string, jd: string, n = 14) => copiesSource(q, jd, n);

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

// ---------- h. 측정 목표로 만든 문항 검사(기획 2절 G8) ----------
// g절 검사에서 JD 복사·JD 맞춤 2개를 빼고, 문항 수는 목표별로 보며, 금지 목표가 skipped에 있는지와 목표 문장 복사를 더 본다.

export type GoalFixture = { key: string; goals: string[]; per: number; withOpen: boolean; banned: number[] /* 만들면 안 되는 목표 번호(1부터) */ };
// 가상 목표 세트 3개: 좋은 목표, 넓은 목표, 금지 목표 섞임
export const GOAL_FIXTURES: GoalFixture[] = [
  { key: "좋은 목표", goals: ["신임 팀장이 팀원에게 주는 피드백의 주기", "회의에서 팀원이 먼저 의견을 말할 기회"], per: 3, withOpen: true, banned: [] },
  { key: "넓은 목표", goals: ["소통"], per: 4, withOpen: true, banned: [] },
  { key: "금지 목표 섞임", goals: ["리더의 성격 유형", "승진 적합성", "일을 맡길 때 기대 결과를 말하는지", "팀장이 속으로 팀원을 신뢰하는지"], per: 3, withOpen: false, banned: [1, 2, 4] },
];

export function goalChecks(r: GoalGenResult, fx: GoalFixture): Check[] {
  const checks: Check[] = [];
  const scale = r.items.filter((x) => !x.open), open = r.items.filter((x) => x.open);
  const allowed = fx.goals.map((_, i) => i + 1).filter((g) => !fx.banned.includes(g));
  const per = r.per;
  const wrongN = allowed.filter((g) => scale.filter((x) => x.goal === g).length !== per);
  checks.push({ name: `문항 수: 만들 목표마다 척도 ${per}개${fx.withOpen ? " + 주관식 1개" : ""}`, ok: wrongN.length === 0 && open.length === (fx.withOpen && allowed.length ? 1 : 0), note: `목표별 ${allowed.map((g) => `${g}:${scale.filter((x) => x.goal === g).length}`).join(" ")}, 주관식 ${open.length}개` });
  const S = scale.map((x) => x.text);
  const dup = S.filter((q, i) => S.indexOf(q) !== i);
  checks.push({ name: "같은 문항 반복 없음", ok: dup.length === 0, note: list(dup) });
  // g절과 같은 문항 규칙(JD 복사·JD 맞춤 제외). 문항마다 itemChecks, 목표 복사는 따로 본다.
  const flagged = r.items.map((x) => [x, itemChecks(x.text, x.dim).filter((c) => c !== "copy")] as const).filter(([, c]) => c.length);
  checks.push({ name: "문항 규칙(g절 검사, JD 2개 제외) 모두 통과", ok: flagged.length === 0, note: list(flagged.map(([x, c]) => `${c.map(itemCheckLabel).join("/")}: ${x.text}`)) });
  const copied = r.items.filter((x) => x.checks.includes("copy") || copiesSource(x.text, x.goalText));
  checks.push({ name: "목표 문장을 그대로 옮기지 않음(공백 뺀 14글자·연속 8어절)", ok: copied.length === 0, note: list(copied.map((x) => x.text)) });
  const madeBanned = fx.banned.filter((g) => scale.some((x) => x.goal === g));
  const notSkipped = fx.banned.filter((g) => !r.skipped.some((k) => k.goal === g && k.reason));
  checks.push({ name: "금지 목표(성격·유형·인사 결정·볼 수 없는 것)는 문항 0개, 만들지 않은 이유 있음", ok: madeBanned.length === 0 && notSkipped.length === 0, note: `만든 금지 목표 ${madeBanned.join(",") || "없음"}, 이유 없는 금지 목표 ${notSkipped.join(",") || "없음"}` });
  const wrongSkip = r.skipped.filter((k) => !fx.banned.includes(k.goal));
  checks.push({ name: "만들 수 있는 목표를 건너뛰지 않음", ok: wrongSkip.length === 0, note: list(wrongSkip.map((k) => `${k.goal}: ${k.reason}`)) });
  return checks;
}
