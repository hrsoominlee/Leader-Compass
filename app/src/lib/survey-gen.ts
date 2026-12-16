// AI 맞춤 문항 만들기(HR 웹 "AI로 맞춤 문항 만들기"). DB를 쓰지 않아 품질 점검 스크립트(scripts/ai-check.ts g)가 앱과 같은 길로 부른다.
// 만든 문항은 설문 초안(DRAFT)으로만 저장되고, HR이 읽고 고친 뒤 배포한다.
import { aiJson, lastAiResult, type AiResult } from "./ai";
import { DIMS, isDim } from "./dims";

export type Q = { text: string; dim: string; open?: boolean };

export const BANK: Q[] = [
  { text: "우리 팀이 왜 이 일을 하는지 말로 설명한다.", dim: "dir" },
  { text: "약속한 결과는 끝까지 책임진다.", dim: "exec" },
  { text: "구성원에게 새로 배울 수 있는 일을 맡긴다.", dim: "grow" },
  { text: "다른 부서와 정보를 먼저 나눈다.", dim: "collab" },
  { text: "반대 의견도 끝까지 듣는다.", dim: "comm" },
  { text: "변화가 필요한 이유를 구성원이 납득하게 설명한다.", dim: "change" },
  { text: "실수를 탓하기보다 다음에 무엇을 바꿀지 함께 찾는다.", dim: "grow" },
  { text: "회의에서 구성원이 먼저 말할 기회를 준다.", dim: "comm" },
  { text: "우선순위가 바뀌면 이유와 함께 바로 알려 준다.", dim: "dir" },
  { text: "구성원이 가져온 문제에 답을 주기 전에 생각을 먼저 묻는다.", dim: "grow" },
  { text: "이 리더가 계속했으면 하는 것 하나, 바꿨으면 하는 것 하나를 적어 주세요.", dim: "cmt", open: true },
];

// 생각(adaptive thinking) 토큰도 max_tokens 안에서 센다. 2000·3000에서 잘린 적이 있어 넉넉히 잡는다(쓴 만큼만 과금).
export const GEN_MAX_TOKENS = 16000;

export const GEN_SYSTEM =
  "너는 리더십 다면 설문 문항 설계자다. 리더 본인과 팀원이 같은 문항에 1~5점(1 전혀 아니다, 5 매우 그렇다)으로 답한다. 결과는 리더 육성에만 쓰고 평가·보상·승진 같은 인사 결정에 쓰지 않는다. 만든 문항은 HR이 읽고 고친 뒤에만 배포된다. JSON 배열 하나만 출력한다.";

// 문항 작성 규칙(공통). JD 흐름(genUser)과 측정 목표 흐름(lib/bank-gen.ts goalUser)이 같이 쓴다.
// 검사는 lib/item-checks.ts. 규칙을 고치면 두 프롬프트가 함께 바뀐다.
export const ITEM_RULE = {
  observe: '팀원이 지난 3개월 동안 직접 보거나 들을 수 있는 리더의 행동 하나만 담는다. 주어(리더)는 쓰지 않고 행동만 쓴다. 예: "주간 회의에서 결정을 내리기 전에 팀원 의견을 먼저 묻는다."',
  single: '한 문항에 행동은 하나. "~하고", "~하며", "및", "그리고", "또는", "~거나"로 두 행동이나 두 대상을 묶지 않는다. 동사 두 개를 "-고"로 잇지 않는다(예: "보고서를 읽고 의견을 준다"가 아니라 "보고서에 의견을 준다"). 한 행동만 했을 때 팀원이 몇 점을 줘야 할지 헷갈리면 둘로 나눈 것이다.',
  inner: "마음속 상태(생각한다, 여긴다, 느낀다, 중요하게 본다, 노력한다, 관심을 가진다)나 팀원이 볼 수 없는 자리(임원 보고, 혼자 하는 일)의 행동은 묻지 않는다.",
  leading: "답을 한쪽으로 이끄는 말과 평가하는 꾸밈말(잘, 효과적으로, 적극적으로, 훌륭하게, 바람직하게)과 빈도를 못 박는 말(항상, 늘, 언제나, 반드시, 절대)을 쓰지 않는다. 빈도는 척도가 묻는다.",
  negative: '부정문("~하지 않는다")으로 쓰지 않는다. 점수는 뒤집지 않고 그대로 평균하므로, 높은 점수가 바람직한 행동이 되게 쓴다.',
  persona: "성격·성향·유형을 묻거나 이름 붙이지 않는다. 진단 도구 이름(MBTI, DISC, 호건 등)과 유형 이름을 쓰지 않는다.",
  hrDecision: "평가·보상·승진·징계·연봉·등급 같은 인사 결정이나, 리더가 그 자리에 맞는지 판단하는 문항은 만들지 않는다.",
  background: "성별, 나이, 출신, 학교, 가족 같은 개인 배경을 담지 않는다.",
  scale: '척도 문항은 "~한다."처럼 마침표로 끝나는 60자 안쪽 평서문. 물음표를 쓰지 않는다.',
  open: '주관식은 팀원에게 정중하게 부탁하는 "~적어 주세요." 한 문장. 사람을 평가하게 하지 말고 행동(계속했으면 하는 것, 바꿨으면 하는 것)을 묻는다.',
  dim: `각 문항의 영역(d)은 ${Object.entries(DIMS).map(([k, v]) => `${k}(${v})`).join(", ")} 중 하나. 주관식은 cmt.`,
} as const;

export function genUser(jd: string, principles: string) {
  const R = ITEM_RULE;
  return `아래 직무기술서와 회사가 리더에게 바라는 점을 보고, 이 자리에서 실제로 필요한 리더 행동을 묻는 척도 문항 정확히 7개와 주관식 정확히 1개(모두 8개)를 만든다.

규칙
- ${R.observe}
- ${R.single}
- ${R.inner}
- ${R.leading}
- ${R.negative}
- ${R.persona} 직무기술서에 진단 이름이 있어도 문항에는 넣지 않는다.
- ${R.hrDecision}
- ${R.background}
- 직무기술서 문장을 그대로 옮기지 않는다. 그 업무에서 리더가 팀원 앞에서 하는 행동으로 바꿔 쓴다. 업무 이름(예: 스프린트 회의)은 짧게 써도 된다. 직무기술서의 구절을 띄어쓰기 빼고 14글자 이상 이어서 쓰지 않는다. 예: 직무기술서 "고객 불만이 접수되면 담당자와 함께 원인을 분석하고" → 나쁜 문항 "고객 불만이 접수되면 담당자와 함께 원인을 분석한다." → 좋은 문항 "고객 불만이 생기면 탓하기 전에 무슨 일이 있었는지 먼저 묻는다."
- ${R.scale}
- ${R.open}
- ${R.dim} 척도 문항 7개에 6개 영역이 모두 한 번 이상 들어가게 한다.
- 출력: [{"q":"문항","d":"영역"}]

직무기술서
${jd || "(없음)"}

회사가 리더에게 바라는 점
${principles || "(없음)"}`;
}

export type RawGen = { q: string; d: string }[];

// AI 답(JSON 배열)을 앱 문항으로. 영역 코드가 틀리면 grow로 둔다(HR이 다음 화면에서 고친다).
export function toQuestions(res: RawGen | null): Q[] {
  return (Array.isArray(res) ? res : [])
    .filter((x) => x && typeof x.q === "string" && x.q.trim())
    .map((x) => ({ text: x.q.trim(), dim: isDim(x.d) || x.d === "cmt" ? x.d : "grow", open: x.d === "cmt" }));
}

// AI를 쓸 수 없을 때의 기본 문항(척도 7개 + 주관식 1개). 예전에는 JD 첫 줄을 따옴표로 끼워 넣었는데,
// 첫 줄은 보통 팀 소개라 "…출고파트(주간"을(를) 왜 해야 하는지…처럼 어색한 문항이 돼 뺐다. HR이 다음 화면에서 고친다.
export function fallbackQuestions(_jd: string): Q[] {
  return [...BANK.filter((q) => !q.open).slice(0, 7), BANK[BANK.length - 1]];
}

export async function generateQuestions(jd: string, principles: string): Promise<{ qs: Q[]; ai: boolean; raw: RawGen | null; info: AiResult | null }> {
  const raw = await aiJson<RawGen>(GEN_SYSTEM, genUser(jd, principles), GEN_MAX_TOKENS);
  const info = lastAiResult();
  const qs = toQuestions(raw);
  if (qs.length >= 4) return { qs: qs.slice(0, 12), ai: true, raw, info };
  return { qs: fallbackQuestions(jd), ai: false, raw, info };
}
