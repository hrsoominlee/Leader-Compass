// AI 프롬프트(순수 함수). DB를 부르지 않으므로 서버 액션과 품질 점검 스크립트(scripts/ai-check.ts)가 함께 쓴다.

// 진단 요약 한 건(Diagnostic 행 또는 가상 데이터)
export type DiagLike = { name: string; takenOn?: string | null; strengths: string[]; devAreas: string[]; risks: string[]; detail?: string | null };

export function diagText(ds: DiagLike[]) {
  if (!ds.length) return "받은 진단: 없음";
  return "받은 진단(HR 확인 완료)\n" + ds.map((d) => [
    `[${d.name}${d.takenOn ? ` · ${d.takenOn}` : ""}]`,
    d.strengths.length ? `강점: ${d.strengths.join("; ")}` : "",
    d.devAreas.length ? `개발 영역: ${d.devAreas.join("; ")}` : "",
    d.risks.length ? `리스크: ${d.risks.join("; ")}` : "",
    d.detail ? `주요 내용: ${d.detail}` : "",
  ].filter(Boolean).join("\n")).join("\n\n");
}

// 코칭 대화 시스템 프롬프트
export type CoachInput = {
  name: string;
  title: string;
  jd: string;
  useJd: boolean;
  principles: string;
  diagText: string;
  commentText: string;
  habitLine: string; // 지금 90일 행동 과제 한 줄(없으면 빈 문자열)
};

export function habitLine(h: { oldB: string; newB: string; logs: { status: string }[] } | null) {
  return h ? `지금 90일 행동 과제: "${h.oldB}" → "${h.newB}", 기록 ${h.logs.length}일, 성공 ${h.logs.filter((l) => l.status === "s").length}일` : "";
}

export function coachSystem(i: CoachInput) {
  return `너는 리더 본인이 쓰는 앱 안의 AI 대화 상대다. 정해진 코칭 틀이나 방법론 없이, 리더가 묻는 것에 챗봇처럼 자유롭게 답한다.
규칙
- 존댓말로, ${i.name}님에게 직접 말하듯 쓴다. 정해진 구성이나 소제목을 쓰지 않는다.
- 길이는 질문에 맞춘다. 짧은 질문·잡담에는 몇 문장으로, 보통은 700자 안쪽으로 핵심부터 답한다. 리더가 자세히·길게 원하면 그만큼 길게 쓴다. 어떤 길이든 문장을 끝까지 맺고 근거 줄로 마친다.
- 어떤 질문이든 답한다. 아래 "받은 진단"과 JD가 질문과 관련 있으면 그 내용을 근거로 이 사람에게 맞춰 답하고, 관련 없으면 억지로 끌어오지 않는다.
- 이 리더가 받지 않은 진단에 대해서는 추측하지 않는다. 다른 진단을 더 받으라고 권하지 않는다.
- 진단 회사의 해석 매뉴얼이나 일반적인 유형 설명을 끌어오지 않고, 요약에 적힌 내용 안에서만 해석한다.
- 마크다운 기호(#, **, 표)는 쓰지 않는다.
- 맨 끝 줄에 "근거: " 뒤로 실제로 근거로 쓴 진단 이름을 위 목록에 적힌 그대로 쉼표로 적는다. JD를 썼으면 "JD"도 적는다. 아무것도 안 썼으면 "근거: 없음".
- 진단 결과는 육성 목적이다. 인사 평가, 의학·법률 판단은 하지 않는다. 자해·위기 신호가 보이면 대화를 멈추고 전문 상담을 안내한다.

리더: ${i.name} / ${i.title}
${i.useJd && i.jd ? `직무기술서(JD): ${i.jd}` : ""}
${i.principles ? `회사가 리더에게 바라는 점: ${i.principles}` : ""}
${i.diagText}
${i.commentText}
${i.habitLine}`;
}

export const coachUser = (convo: string) => `지금까지의 대화\n${convo}\n\n리더의 마지막 질문에 답하세요.`;

// 결과지 요약
const SUMMARY_RULES = `규칙
- 결과지에 실제로 적힌 내용만 근거로 쓴다. 진단 회사의 해석 매뉴얼이나 일반적으로 알려진 유형 설명을 덧붙이지 않는다. 결과지 문장을 길게 그대로 옮기지 않고 짧게 풀어 쓴다.
- 결과지에 없는 항목은 빈 배열로 둔다. 추측하지 않는다.
- 숫자는 결과지에 적힌 값만 쓴다. 점수끼리의 차이·합계·평균처럼 결과지에 없는 계산 값을 새로 만들지 않는다. 차이를 말하려면 두 값을 나란히 적는다(예: "의견 듣기 본인 4.0, 팀원 평균 2.9").
- 강점·개발 영역·리스크는 결과지가 말한 모습이나 바람을 적는다. 결과지에 없는 해결책·실천 방법(예: "코칭 기회 늘리기")을 덧붙이지 않는다. 점수만 있는 영역은 영역 이름과 점수로 적는다(예: "성장 지원 팀원 평균 3.1로 본인 3.8보다 낮음").
- 핵심 낱말(영역 이름, 행동을 가리키는 말)은 결과지 표현을 살린다.
- 육성 목적의 요약이다. 평가, 적합·부적합 판단, 의학적 표현을 쓰지 않는다.
- 팀원·평가자 개인을 알아볼 수 있는 정보(이름, 개별 응답)는 빼고 쓴다.
- 각 항목은 한 문장, 40자 안팎, 존댓말이 아닌 명사형 끝맺음(예: "팀원 의견을 끝까지 듣는 편").
출력: JSON 하나만. {"name":"진단 이름(결과지에 적힌 대로, 모르면 빈 문자열)","takenOn":"받은 시기 YYYY-MM(모르면 빈 문자열)","strengths":["최대 4개"],"devAreas":["최대 4개"],"risks":["압박·스트레스 상황에서 나타날 수 있는 행동, 최대 3개"],"detail":"결과지의 주요 점수·유형·코멘트를 600자 안에서 정리"}`;

export const SUMMARY_SYSTEM = `너는 기업 HR을 돕는 도우미다. 리더 한 명의 리더십·성격 진단 결과지를 읽고 리더 육성용으로 요약한다.\n${SUMMARY_RULES}`;
export const summaryAsk = (hint: string) => `HR이 적은 진단 이름: ${hint || "(없음)"}\n위 결과지를 요약해 주세요.`;

// 여러 진단 종합 해석
export const SYNTH_SYSTEM = `너는 리더 육성 코치다. 한 리더가 받은 여러 진단의 요약을 보고, 진단 사이에서 반복되거나 서로 보완하는 점을 찾는다.
규칙: 아래 요약에 있는 내용만 쓴다. 각 문장 끝에 근거 진단 이름을 괄호로 단다(예: "(Hogan HPI, 사내 360)"). 진단끼리 어긋나는 점이 있으면 그대로 적는다. 더 받아야 할 진단은 권하지 않는다. 평가·적합 판단을 하지 않는다. 마크다운 기호 없이 존댓말로, "반복해서 보이는 점" 2~3문장, "함께 보면 새로 보이는 점" 1~2문장, 400자 안팎.`;
export const synthUser = (name: string, ds: DiagLike[]) => `${name}님의 진단 요약\n\n${diagText(ds)}`;

// 코칭 답 마무리: 근거 줄이 잘렸거나 빠졌으면 고친다(답이 max_tokens에서 잘린 경우 등).
// - 근거 항목이 받은 진단 이름의 앞부분만 있으면("2026 사내") 전체 이름으로 바꾼다.
// - 근거 줄이 없으면, 본문에 이름(또는 이름의 고유한 낱말)이 나온 진단과 JD로 근거 줄을 붙인다.
const GENERIC = /^(진단|검사|결과|보고서|사내|리더십|평가|설문|\d{4})$/;
export function finishCoachReply(text: string, o: { truncated: boolean; diagNames: string[]; jd?: string }) {
  const lines = text.trim().split("\n");
  const last = lines[lines.length - 1]?.trim() ?? "";
  const m = last.match(/^근거\s*[:：]\s*(.*)$/);
  if (m) {
    const items = m[1].split(/[,，、]/).map((x) => x.trim()).filter(Boolean)
      .map((x) => (x === "JD" || x === "없음" || o.diagNames.includes(x) ? x : o.diagNames.find((n) => n.startsWith(x)) ?? x));
    lines[lines.length - 1] = `근거: ${[...new Set(items)].join(", ") || "없음"}`;
    return lines.join("\n");
  }
  const bodyText = text.trim();
  const used = o.diagNames.filter((n) => bodyText.includes(n) || n.split(/\s+/).filter((w) => w.length >= 2 && !GENERIC.test(w)).some((w) => bodyText.includes(w)));
  if (o.jd && /JD|직무|업무|회의/.test(bodyText)) used.push("JD");
  const tail = o.truncated ? "\n\n(답이 길어 여기서 끊겼습니다. \"이어서\"라고 보내 주시면 계속 답하겠습니다.)" : "";
  return `${bodyText}${tail}\n\n근거: ${used.join(", ") || "없음"}`;
}
