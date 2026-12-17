"use server";
// 성장 계획 8단계 서버 액션(새 화면용). 모두 requireConsentedLeader로 시작하고, 로그인한 리더 본인 + 회사로만 저장한다(lib/growth.ts).
// 화면은 디자인 확정 뒤 frontend가 붙인다. 결과는 { ok, error, field }로 돌려준다(useActionState로 받기 좋게).
// 폼 값: 목록은 같은 이름 여러 칸(getAll), 묶음(목표·보상 메뉴·상황 시각·재발 대비)은 JSON 한 칸.
import { revalidatePath } from "next/cache";
import { requireConsentedLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import * as G from "@/lib/growth";
import * as S from "@/lib/supporter";
import type { LogOp } from "@/lib/growth-rules";
import { suggestBehaviors, type SuggestResult } from "@/lib/grow-suggest";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const all = (f: FormData, k: string) => f.getAll(k).map((v) => String(v).trim()).filter(Boolean);
const json = <T,>(f: FormData, k: string, d: T): T => { try { return JSON.parse(s(f, k) || "null") ?? d; } catch { return d; } };
const yes = (f: FormData, k: string) => ["1", "on", "true"].includes(s(f, k));
const hid = (f: FormData) => s(f, "id") || undefined;

async function who() {
  const u = await requireConsentedLeader();
  return { id: u.id, orgId: u.orgId, name: u.name };
}
function done<T>(r: T) {
  revalidatePath("/me/grow");
  revalidatePath("/me");
  return r;
}

const goalInput = (f: FormData) => ({
  oldB: s(f, "oldB"), newB: s(f, "newB"), metric: s(f, "metric"), situation: s(f, "situation"), mode: s(f, "mode"),
  cueTimes: json(f, "cueTimes", []), gains: all(f, "gains"), losses: all(f, "losses"), reminder: s(f, "reminder"), origin: s(f, "origin"), basis: s(f, "basis"),
});

// 성장 계획 시작 화면 "다시 제안받기": 캐시를 무시하고 AI 제안을 새로 만든다(리더 하루 한도 AI_SUGGEST_PER_DAY + 회사 하루 한도).
// 실패하면 이전 제안은 그대로 두고 { status, message }를 돌려준다.
export async function refreshSuggestionsAction(): Promise<SuggestResult> {
  const r = await suggestBehaviors(await who(), { refresh: true });
  revalidatePath("/me/grow");
  return r;
}

export async function confirmGoalAction(f: FormData) { return done(await G.confirmGoal(await who(), goalInput(f))); }
export async function editGoalAction(f: FormData) { return done(await G.editGoal(await who(), hid(f), goalInput(f))); }

// 하루 기록: op = done | miss | none | done-1 | miss-1, which = today | yesterday
export async function recordAction(op: LogOp, f: FormData) {
  return done(await G.record(await who(), { habitId: hid(f), which: s(f, "which") === "yesterday" ? "yesterday" : "today", op }));
}

export async function addAbcAction(f: FormData) {
  return done(await G.addAbc(await who(), { habitId: hid(f), which: s(f, "which") === "yesterday" ? "yesterday" : "today", when: s(f, "when"), a: s(f, "a"), b: s(f, "b"), c: s(f, "c"), later: s(f, "later"), nextChange: s(f, "nextChange") }));
}

export async function confirmPatternAction(f: FormData) {
  return done(await G.confirmPattern(await who(), { habitId: hid(f), a: s(f, "a"), b: s(f, "b"), c: s(f, "c"), chain: all(f, "chain"), breakAt: Number(s(f, "breakAt")), breakAction: s(f, "breakAction") }));
}

export async function savePlanAction(f: FormData) {
  return done(await G.savePlan(await who(), {
    habitId: hid(f), cues: all(f, "cues"), selfTalk: s(f, "selfTalk"), incompatible: yes(f, "incompatible"), breakAction: s(f, "breakAction"), rehearsal: s(f, "rehearsal"),
    level1Sits: all(f, "level1Sits"), level2Sits: all(f, "level2Sits"), goals: json(f, "goals", []), rewardMenu: json(f, "rewardMenu", []), selfPraise: s(f, "selfPraise"),
    favorite: s(f, "favorite"), teamResult: s(f, "teamResult"), startLevel: Number(s(f, "startLevel")) || 1,
  }));
}

export async function editGoalsAction(f: FormData) { return done(await G.editGoals(await who(), hid(f), json(f, "goals", []))); }
export async function startRunAction(f: FormData) { return done(await G.startRun(await who(), hid(f), yes(f, "agree"))); }
export async function levelUpAction(up: boolean, f: FormData) { return done(await G.chooseLevelUp(await who(), hid(f), up)); }
export async function lowerLevelAction(f: FormData) { return done(await G.lowerLevel(await who(), hid(f))); }
export async function startMaintenanceAction(f: FormData) { return done(await G.startMaintenance(await who(), hid(f))); }
export async function continueRunAction(f: FormData) { return done(await G.continueRun(await who(), hid(f))); }
export async function returnToRunAction(f: FormData) { return done(await G.returnToRun(await who(), hid(f))); }
export async function finishAction(kind: "GOAL" | "STOP", f: FormData) { return done(await G.finishPlan(await who(), hid(f), kind)); }
export async function changePlanAction(f: FormData) { return done(await G.changePlan(await who(), hid(f))); }
export async function claimRewardAction(f: FormData) { return done(await G.claimReward(await who(), hid(f), Number(s(f, "index")))); }
export async function saveRelapseAction(f: FormData) { return done(await G.saveRelapse(await who(), hid(f), json(f, "pairs", []), s(f, "afterMiss"))); }
export async function saveMaintPlanAction(f: FormData) { return done(await G.saveMaintPlan(await who(), hid(f), all(f, "dropCues"), s(f, "naturalResult"))); }
// 흔들렸어요는 화면을 다시 그리지 않는다: 다시 그리면 카드가 사라져 "같은 계획 다시 시작" 안내를 볼 수 없다(카드가 "괜찮아요"·다시 시작에서 스스로 새로고침).
export async function answerCheckAction(answer: "KEEP" | "SHAKY", f: FormData) { const r = await G.answerCheck(await who(), s(f, "checkId"), answer); return answer === "SHAKY" ? r : done(r); }
export async function restartSameAction(f: FormData) { return done(await G.restartSame(await who(), s(f, "checkId"), Number(s(f, "level")), yes(f, "agree"))); }
export async function saveRemindersAction(f: FormData) { return done(await G.saveReminders(await who(), { cueOn: yes(f, "cueOn"), dayEndOn: yes(f, "dayEndOn"), dayEndTime: s(f, "dayEndTime") || "18:00" })); }

// 지지자(HR은 부를 수 없음: requireConsentedLeader). 발송은 꺼져 있다.
export async function saveSupporterAction(f: FormData) { return done(await S.saveSupporter(await who(), hid(f), { name: s(f, "name"), role: s(f, "role"), email: s(f, "email") })); }
export async function supporterMailAction(on: boolean, f: FormData) { return done(await S.setSupporterMail(await who(), hid(f), { on, informed: yes(f, "informed"), agree: yes(f, "agree") })); }

// 단계 설명 카드를 봤음(닫기·마지막 버튼 무엇이든). 리더 단위로 저장해 새 계획에서도 다시 뜨지 않는다. HR에 보이지 않음.
export async function markStepSeenAction(step: number) {
  const u = await who();
  if (!Number.isInteger(step) || step < 1 || step > 8) return { ok: false as const, error: "단계를 확인해 주세요." };
  const cur = await db.user.findFirst({ where: { id: u.id, orgId: u.orgId }, select: { growthSeenSteps: true } });
  if (cur && !cur.growthSeenSteps.includes(step)) await db.user.update({ where: { id: u.id }, data: { growthSeenSteps: { set: [...cur.growthSeenSteps, step].sort() } } });
  return { ok: true as const };
}
