// 측정 목표로 AI 문항 만들기(기획 docs/specs/2026-12-16-hr-admin-feedback.md 2절 G). DB를 쓰지 않아 scripts/ai-check.ts h절이 앱과 같은 길로 부른다.
// 저장은 lib/bank.ts saveGeneratedItems(모두 origin AI, status REVIEW). 리더 정보(이름·JD·진단)는 보내지 않는다.
import { aiJson, lastAiResult, type AiResult } from "./ai";
import { isDim } from "./dims";
import { itemChecks, type ItemCheck } from "./item-checks";
import { GEN_MAX_TOKENS, ITEM_RULE } from "./survey-gen";

export const GOAL_MAX_LINES = 5;
export const GOAL_MAX_LEN = 100;
export const GOAL_PER_MIN = 2;
export const GOAL_PER_MAX = 5;
export const GOAL_SCALE_MAX = 20; // 한 번에 척도 문항 최대

export const GOAL_SYSTEM =
  "너는 리더십 다면 설문 문항 설계자다. 리더 본인과 팀원이 같은 문항에 1~5점(1 전혀 아니다, 5 매우 그렇다)으로 답한다. 결과는 리더 육성에만 쓰고 평가·보상·승진 같은 인사 결정에 쓰지 않는다. 만든 문항은 HR이 읽고 확인한 뒤에만 설문에 쓸 수 있다. JSON 객체 하나만 출력한다.";

// 보내기 전에 막는 목표: 성격·유형, 인사 결정, 팀원이 볼 수 없는 것. AI에도 같은 규칙을 주지만, 분명한 것은 보내지 않는다.
const BLOCK: [RegExp, string][] = [
  [/성격|성향|기질|(리더|리더십|행동|성격|업무) ?(유형|타입)|유형 ?(검사|진단|분류)|MBTI|DISC|에니어그램|호건|Hogan|버크만|빅 ?파이브|외향|내향/i, "성격·유형은 팀원이 행동으로 답할 수 없어 문항을 만들지 않았어요."],
  [/승진|보상|연봉|성과급|인사 ?평가|고과|징계|해고|등급|적합성|적합한지|적격|후계자 선발|발탁|역량 평가/, "인사 결정(평가·승진·보상·적합성)에 쓰는 문항은 만들지 않아요. 결과는 육성에만 씁니다."],
  [/속마음|마음속|진심|가치관|생각하는지|느끼는지|임원 보고|경영진 보고|혼자 (일|있)/, "팀원이 직접 볼 수 없는 것이라 문항을 만들지 않았어요."],
];
export function blockedGoal(goal: string): string | null {
  for (const [re, reason] of BLOCK) if (re.test(goal)) return reason;
  return null;
}

export type GoalInput = { goals: string[]; perGoal: number; withOpen: boolean; principles: string };
export type GoalField = "goals" | "perGoal";

// 입력 확인(G6). 줄마다 앞 기호를 떼고 빈 줄을 버린다.
export function parseGoals(text: string): { goals: string[]; error?: string } {
  const goals = text.split("\n").map((x) => x.replace(/^\s*(?:[-•·*]|\d{1,2}[.)])\s*/, "").trim()).filter(Boolean);
  if (!goals.length) return { goals, error: "측정하고 싶은 것을 한 줄 이상 적어 주세요." };
  if (goals.length > GOAL_MAX_LINES) return { goals, error: `측정 목표는 ${GOAL_MAX_LINES}줄까지 적을 수 있어요.` };
  const long = goals.findIndex((g) => g.length > GOAL_MAX_LEN);
  if (long >= 0) return { goals, error: `${long + 1}번째 줄이 ${goals[long].length}자예요. 줄마다 ${GOAL_MAX_LEN}자 이하로 적어 주세요.` };
  return { goals };
}
export const clampPer = (n: number) => Math.max(GOAL_PER_MIN, Math.min(GOAL_PER_MAX, Number.isFinite(n) ? Math.round(n) : 3));
// 목표 수 × 목표당 개수가 20을 넘으면 목표당 개수를 줄인다(5줄 × 5개 → 4개).
export const effectivePer = (goalCount: number, per: number) => Math.max(1, Math.min(clampPer(per), Math.floor(GOAL_SCALE_MAX / Math.max(1, goalCount))));

export function goalUser(goals: { no: number; text: string }[], per: number, withOpen: boolean, principles: string) {
  const R = ITEM_RULE;
  return `아래 측정 목표마다, 그 목표를 팀원이 볼 수 있는 리더 행동으로 묻는 척도 문항을 정확히 ${per}개씩 만든다.${withOpen ? " 그리고 목표 전체에 대해 주관식 1개를 만든다." : " 주관식은 만들지 않는다."}

규칙
- ${R.observe}
- ${R.single}
- ${R.inner}
- ${R.leading}
- ${R.negative}
- ${R.persona} 목표에 진단 이름이 있어도 문항에는 넣지 않는다.
- ${R.hrDecision}
- ${R.background}
- 측정 목표 문장을 그대로 옮기지 않는다. 목표 문장을 띄어쓰기 빼고 14글자 이상 이어서 쓰지 않는다. 목표가 넓으면(예: "소통") 그 안에서 팀원이 볼 수 있는 서로 다른 행동으로 좁혀 쓴다.
- 목표가 성격·유형을 재려는 것, 인사 결정(평가·승진·보상·적합성)에 쓰려는 것, 팀원이 볼 수 없는 것(마음속, 윗선 보고)이면 그 목표로는 문항을 만들지 않고 skipped에 이유를 존댓말 한 줄로 적는다.
- ${R.scale}
- ${R.open}
- ${R.dim} 목표에 가장 가까운 영역을 고른다.
- 문항마다 goal에 측정 목표 번호를 적는다. 주관식도 가장 가까운 목표 번호를 적는다.
- 출력: {"items":[{"goal":1,"q":"문항","d":"영역"}],"skipped":[{"goal":2,"reason":"이유"}]}

측정 목표
${goals.map((g) => `${g.no}. ${g.text}`).join("\n")}

회사가 리더에게 바라는 점
${principles || "(없음)"}`;
}

export type RawGoalGen = { items?: { goal?: unknown; q?: unknown; d?: unknown }[]; skipped?: { goal?: unknown; reason?: unknown }[] };
export type GoalItem = { goal: number; goalText: string; text: string; dim: string; open: boolean; checks: ItemCheck[] };
export type GoalSkip = { goal: number; goalText: string; reason: string };
export type GoalGenResult = {
  ok: boolean; // AI 문항을 받음(하나 이상) 또는 모든 목표가 막힘
  items: GoalItem[];
  skipped: GoalSkip[];
  per: number;
  raw: RawGoalGen | null;
  info: AiResult | null;
  error?: string; // 사람이 읽을 이유(키 없음, 한도, JSON 없음)
  prompt?: string; // 보낸 요청 본문(점검 스크립트 G7용, 화면에 쓰지 않음)
};

// AI 답 → 문항. 목표 번호가 없거나 막힌 목표면 버리고, 목표당 per개·주관식 1개·척도 20개로 자른다. 걸린 원칙은 문항마다 checks.
export function toGoalItems(raw: RawGoalGen | null, goals: string[], allowed: number[], per: number, withOpen: boolean): { items: GoalItem[]; skipped: GoalSkip[] } {
  const items: GoalItem[] = [];
  const perCount = new Map<number, number>();
  let openN = 0;
  const firstAllowed = allowed[0];
  for (const x of Array.isArray(raw?.items) ? raw!.items : []) {
    if (!x || typeof x.q !== "string" || !x.q.trim()) continue;
    const d = String(x.d ?? "");
    const open = d === "cmt";
    let g = Number(x.goal);
    if (!allowed.includes(g)) { if (open && firstAllowed) g = firstAllowed; else continue; }
    if (open) { if (!withOpen || openN >= 1) continue; openN++; }
    else {
      const n = perCount.get(g) ?? 0;
      if (n >= per || items.filter((i) => !i.open).length >= GOAL_SCALE_MAX) continue;
      perCount.set(g, n + 1);
    }
    const text = x.q.trim().slice(0, 200);
    const goalText = goals[g - 1];
    items.push({ goal: g, goalText, text, dim: open ? "cmt" : isDim(d) ? d : "grow", open, checks: itemChecks(text, d, goalText) });
  }
  const skipped: GoalSkip[] = [];
  for (const s of Array.isArray(raw?.skipped) ? raw!.skipped : []) {
    const g = Number(s?.goal);
    if (!goals[g - 1] || skipped.some((k) => k.goal === g) || items.some((i) => i.goal === g && !i.open)) continue;
    skipped.push({ goal: g, goalText: goals[g - 1], reason: String(s?.reason ?? "").trim().slice(0, 120) || "이 목표로는 문항을 만들지 않았어요." });
  }
  // 문항도 없고 이유도 없는 목표
  for (const g of allowed) if (!items.some((i) => i.goal === g && !i.open) && !skipped.some((k) => k.goal === g))
    skipped.push({ goal: g, goalText: goals[g - 1], reason: "AI가 이 목표로 문항을 만들지 못했어요. 목표를 행동으로 좁혀 다시 적어 주세요." });
  return { items, skipped };
}

// 만들기. 막힌 목표는 보내지 않는다. 모두 막히면 AI를 부르지 않는다(사용량도 쓰지 않음).
export async function generateFromGoals(input: GoalInput): Promise<GoalGenResult> {
  const goals = input.goals;
  const per = effectivePer(goals.length, input.perGoal);
  const pre: GoalSkip[] = [];
  const allowed: number[] = [];
  goals.forEach((t, i) => { const r = blockedGoal(t); if (r) pre.push({ goal: i + 1, goalText: t, reason: r }); else allowed.push(i + 1); });
  if (!allowed.length) return { ok: true, items: [], skipped: pre, per, raw: null, info: null };
  const prompt = goalUser(allowed.map((no) => ({ no, text: goals[no - 1] })), per, input.withOpen, input.principles);
  const raw = await aiJson<RawGoalGen>(GOAL_SYSTEM, prompt, GEN_MAX_TOKENS);
  const info = lastAiResult();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, items: [], skipped: pre, per, raw: null, info, prompt, error: info?.limited ? info.error : info?.error === "API 키 없음" ? "AI 연결이 설정되지 않아 문항을 만들 수 없어요. 문항 추가로 직접 넣어 주세요." : "AI 답을 읽지 못했어요. 잠시 뒤 다시 만들어 주세요." };
  }
  const r = toGoalItems(raw, goals, allowed, per, input.withOpen);
  const skipped = [...pre, ...r.skipped].sort((a, b) => a.goal - b.goal);
  return { ok: true, items: r.items, skipped, per, raw, info, prompt };
}
