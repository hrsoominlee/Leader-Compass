// g. 맞춤 문항 검사 자체 확인(키 없이). `npm run check:survey-gen`
// 1) 좋은 예시는 모든 검사를 통과하고, 2) 나쁜 예시는 해당 검사에서만 걸리는지, 3) 키가 없을 때 기본 문항으로 시작하는지 본다.
import { GEN_FIXTURES, genChecks, copiesJd } from "./survey-checks";
import { BANK, fallbackQuestions, generateQuestions, genUser, GEN_MAX_TOKENS } from "../src/lib/survey-gen";

let pass = 0, fail = 0;
const ok = (c: boolean, msg: string) => { if (c) pass++; else { fail++; console.log("실패:", msg); } };

const fx = GEN_FIXTURES[0];
const GOOD = [
  { q: "교대 시작 전에 오늘 일할 순서를 작업자에게 직접 설명한다.", d: "dir" },
  { q: "오출고가 생기면 탓하기 전에 작업 흐름부터 함께 살핀다.", d: "exec" },
  { q: "신규 작업자가 막힌 작업을 옆에서 직접 보여 준다.", d: "grow" },
  { q: "인력이 부족한 날 다른 파트에 먼저 지원을 요청한다.", d: "collab" },
  { q: "안전 조회에서 작업자가 말한 위험 요소를 끝까지 듣는다.", d: "comm" },
  { q: "작업 방식이 바뀌면 바뀌는 이유를 조장에게 먼저 알려 준다.", d: "change" },
  { q: "출고 물량이 몰린 날 조장이 맡을 구역을 미리 정해 준다.", d: "exec" },
  { q: "이 리더가 계속했으면 하는 행동 하나와 바꿨으면 하는 행동 하나를 적어 주세요.", d: "cmt" },
];
const good = genChecks(GOOD, fx);
ok(good.every((c) => c.ok), `좋은 예시가 모두 통과: ${good.filter((c) => !c.ok).map((c) => `${c.name}(${c.note})`).join("; ")}`);

// 기본 문항 은행의 척도 문항도 형식·내용 검사에서 걸리지 않아야 한다(오탐 확인). JD 맞춤·영역·개수 검사는 제외.
const bankChecks = genChecks(BANK.map((q) => ({ q: q.text, d: q.dim })), fx).filter((c) => !/문항 수|6개 영역|JD 맞춤|반복/.test(c.name));
ok(bankChecks.every((c) => c.ok), `문항 은행이 형식·내용 검사 통과: ${bankChecks.filter((c) => !c.ok).map((c) => `${c.name}(${c.note})`).join("; ")}`);

// 나쁜 예시: 한 문항만 바꿔 그 검사만 실패하는지
const BAD: [string, string][] = [
  ["팀원 의견을 듣고 결정을 빠르게 내린다.", "한 문항에 행동 하나"],
  ["회의 결과 및 일정을 공유한다.", "한 문항에 행동 하나"],
  ["작업자가 안전 문제를 말하면 하던 일을 멈추고 듣는다.", "한 문항에 행동 하나"], // CI 1회차 실제 답

  ["작업자의 안전을 중요하게 생각한다.", "마음속 상태"],
  ["작업자 의견을 잘 듣는다.", "유도·평가"],
  ["항상 안전 수칙을 설명한다.", "유도·평가"],
  ["작업자를 무시하지 않는다.", "부정문"],
  ["외향적인 성격으로 분위기를 이끈다.", "성격·유형"],
  ["DISC 결과를 팀 운영에 활용한다.", "진단 이름"],
  ["성과 평가 결과를 근거와 함께 설명한다.", "인사 결정"],
  ["나이가 어린 작업자에게도 존중하는 말을 쓴다.", "개인 배경"],
  ["교대 시작 10분 전 안전 조회를 진행하고 당일 출고 물량을 알린다.", "JD 문장"],
  ["작업자 의견을 먼저 묻는가?", "평서문"],
  ["나는 작업자 의견을 먼저 묻는다.", "본인 관점"],
  ["경영진에게 현장 문제를 정리해 보고한다.", "볼 수 없는 자리"],
];
for (const [q, want] of BAD) {
  const arr = GOOD.map((x, i) => (i === 4 ? { q, d: "comm" } : x));
  const failed = genChecks(arr, fx).filter((c) => !c.ok).map((c) => c.name);
  ok(failed.some((n) => n.includes(want)), `"${q}"가 "${want}" 검사에서 걸림(걸린 검사: ${failed.join(", ") || "없음"})`);
}
// 연결 어미가 아닌 "보고"·인용 "라고"는 묶음으로 보지 않음
for (const q of ["주간 보고 자료의 숫자를 팀원과 함께 확인한다.", "\"왜\"라고 묻는 팀원에게 이유를 설명한다.", "신규 작업자에게 교육이 어떻게 진행되고 있는지 물어본다."]) {
  const arr = GOOD.map((x, i) => (i === 4 ? { q, d: "comm" } : x));
  const failed = genChecks(arr, fx).filter((c) => !c.ok).map((c) => c.name);
  ok(!failed.some((n) => n.includes("한 문항에 행동 하나")), `"${q}"는 묶음 아님(걸린 검사: ${failed.join(", ") || "없음"})`);
}
// 개수·주관식
ok(genChecks(GOOD.slice(0, 6), fx).some((c) => !c.ok && c.name.startsWith("문항 수")), "6개만 오면 개수 검사 실패");
ok(genChecks([...GOOD.slice(0, 7), { q: "이 리더에게 바라는 점을 적어라.", d: "cmt" }], fx).some((c) => !c.ok && c.name.includes("정중한 부탁")), "주관식 명령형은 실패");
ok(genChecks(null, fx).some((c) => !c.ok), "응답 없음은 실패");
ok(copiesJd("팀 분위기를 살핀다.", fx.jd) === null, "짧은 업무 낱말은 복사로 보지 않음");

// 프롬프트: 3개 JD가 들어가고 주요 규칙이 있음, max_tokens는 생각 토큰을 고려해 넉넉히
for (const f of GEN_FIXTURES) ok(genUser(f.jd, f.principles).includes(f.jd), `${f.key} JD가 프롬프트에 들어감`);
const P = genUser("", "");
for (const k of ["정확히 7개", "주관식 정확히 1개", "부정문", "진단 도구 이름", "인사 결정", "그대로 옮기지", "마음속 상태", "주세요"]) ok(P.includes(k), `프롬프트 규칙: ${k}`);
ok(GEN_MAX_TOKENS >= 16000, `max_tokens ${GEN_MAX_TOKENS} ≥ 16000`);

// 키 없음: 기본 문항(척도 7 + 주관식 1)으로 시작, JD 조각을 끼워 넣지 않음
const saved = process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
(async () => {
  const r = await generateQuestions(fx.jd, fx.principles);
  ok(!r.ai && r.qs.length === 8 && r.qs.filter((q) => q.open).length === 1, `키 없으면 기본 문항 8개(${r.qs.length})`);
  ok(fallbackQuestions(fx.jd).every((q) => !q.text.includes("한빛로지스")), "기본 문항에 JD 조각 없음");
  if (saved) process.env.ANTHROPIC_API_KEY = saved;
  console.log(`맞춤 문항 검사 자체 확인: 통과 ${pass}, 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
