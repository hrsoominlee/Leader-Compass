"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireConsentedLeader, requireLeader } from "@/lib/auth";
import { readAnswers } from "@/components/QuestionForm";
import { aiCall } from "@/lib/ai";
import { citedAnswer, commentText } from "@/lib/diagnostics";
import { leaderDiagnostics } from "@/lib/diag-scores";
import { factsOf, structuredDiagText } from "@/lib/diag-text";
import { coachSystem, coachUser, finishCoachReply, habitLine } from "@/lib/coach";
import { CONSENT_VERSION } from "@/lib/consent";
import { queueMail, appUrl } from "@/lib/mail";
import { changePlan, record } from "@/lib/growth";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function consent() {
  const u = await requireLeader();
  await db.user.update({ where: { id: u.id }, data: { consentAt: new Date(), consentVersion: CONSENT_VERSION } });
  redirect("/me");
}

export async function submitSelf(f: FormData) {
  const u = await requireConsentedLeader();
  const t = await db.surveyTarget.findFirst({ where: { id: s(f, "id"), leaderId: u.id }, include: { survey: { include: { questions: true } } } });
  if (!t || t.selfDoneAt || t.survey.status !== "LIVE") redirect("/me");
  const ans = readAnswers(f, t!.survey.questions);
  await db.$transaction([
    db.response.deleteMany({ where: { targetId: t!.id, fromRater: false } }),
    db.response.createMany({ data: ans.filter((a) => a.value != null || a.text).map((a) => ({ ...a, targetId: t!.id, fromRater: false })) }),
    db.surveyTarget.update({ where: { id: t!.id }, data: { selfDoneAt: new Date() } }),
  ]);
  redirect("/me?m=" + encodeURIComponent("응답을 보냈어요. 팀원 응답이 모이고 HR이 마감하면 결과가 열립니다."));
}

export async function sendChat(f: FormData) {
  const u = await requireConsentedLeader();
  const q = s(f, "q").slice(0, 2000);
  if (!q) return;
  await db.chatMessage.create({ data: { leaderId: u.id, role: "me", text: q, logged: u.org.chatLogging } });
  const [ds, cmt, hist, habit] = await Promise.all([
    leaderDiagnostics(u.orgId, u.id), // 확정만, 회사로 거름, 응답 수 미달 집단 가림
    commentText(u.orgId, u.id),
    db.chatMessage.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.habit.findFirst({ where: { orgId: u.orgId, leaderId: u.id, active: true }, select: { oldB: true, newB: true, logs: { select: { done: true, miss: true, kind: true } } } }),
  ]);
  const system = coachSystem({
    name: u.name, title: u.title, jd: u.jd, useJd: u.org.useJd, principles: u.org.leaderPrinciples,
    diagText: structuredDiagText(ds), commentText: cmt, habitLine: habitLine(habit),
  });
  const convo = hist.reverse().map((m) => `${m.role === "me" ? "리더" : "코치"}: ${m.text}`).join("\n\n");
  // 답은 인용 검사기로 거른다(확정 점수 표에 없는 숫자·받지 않은 진단을 인용한 문장은 다시 만들거나 지움).
  const { text: a } = await citedAnswer(async (note) => {
    const r = await aiCall(system, coachUser(convo) + note, 3000);
    return r.text ? finishCoachReply(r.text, { truncated: r.truncated, diagNames: ds.map((d) => d.name), jd: u.org.useJd ? u.jd : "" }) : null;
  }, factsOf(ds));
  await db.chatMessage.create({ data: { leaderId: u.id, role: "bot", logged: u.org.chatLogging, text: a ?? "지금은 AI 코치에 연결할 수 없습니다. 잠시 뒤 다시 물어봐 주세요. 계속 안 되면 HR 담당자에게 알려 주세요." } });
  revalidatePath("/me/coach");
}

// 지금 화면(디자인 확정 전)의 "이 행동으로 시작" 버튼. 새 규칙으로는 "목표 확정하고 관찰 시작"이다.
// 지금 화면에는 상황·기록 방식 칸이 없어 상황은 빈 값, 기록 방식은 일 기록으로 시작한다. 새 화면은 grow-actions.ts confirmGoalAction을 쓴다.
export async function startHabit(f: FormData) {
  const u = await requireConsentedLeader();
  const who = { id: u.id, orgId: u.orgId, name: u.name };
  const cur = await db.habit.findFirst({ where: { orgId: u.orgId, leaderId: u.id, active: true }, select: { id: true, state: true } });
  if (cur?.state === "LEGACY") await changePlan(who, cur.id); // 이전 방식 계획은 바꿈으로 끝낸다(기록 보존)
  else if (cur) redirect("/me/grow");
  const newB = s(f, "nw"), oldB = s(f, "old"), metric = s(f, "metric");
  if (!newB || !oldB || !metric) redirect("/me/grow");
  await db.habit.create({ data: { orgId: u.orgId, leaderId: u.id, oldB, newB, metric, situation: s(f, "situation"), mode: "day", state: "OBSERVE", active: true } });
  await db.reminderSetting.upsert({ where: { leaderId: u.id }, create: { orgId: u.orgId, leaderId: u.id }, update: {} });
  redirect("/me/grow");
}

// 버튼별 상태는 bind로 넘긴다(폼 제출 버튼의 name/value가 서버 액션에 실리지 않는 경우가 있어서).
export async function logHabitAs(status: string, f: FormData) {
  f.set("status", status);
  return logHabit(f);
}

// 지금 화면의 오늘 기록(s 했어요 / f 못 했어요 / n 상황 없었어요). 관찰 중이면 관찰 기록(새 행동 나왔어요 / 예전처럼), 시작 뒤면 실행 기록으로 저장된다.
export async function logHabit(f: FormData) {
  const u = await requireConsentedLeader();
  const op = ({ s: "done", f: "miss", n: "none" } as const)[s(f, "status") as "s" | "f" | "n"] ?? "none";
  await record({ id: u.id, orgId: u.orgId, name: u.name }, { habitId: s(f, "id") || undefined, op, ...(f.has("note") ? { note: s(f, "note") } : {}) });
  revalidatePath("/me/grow");
  revalidatePath("/me");
}

export async function stopHabit(f: FormData) {
  const u = await requireConsentedLeader();
  await changePlan({ id: u.id, orgId: u.orgId, name: u.name }, s(f, "id") || undefined);
  redirect("/me/grow");
}

export async function askHR(f: FormData) {
  const u = await requireConsentedLeader();
  const text = s(f, "text").slice(0, 1000);
  if (!text) redirect("/me");
  await db.inquiry.create({ data: { orgId: u.orgId, leaderId: u.id, text } });
  const hrs = await db.user.findMany({ where: { orgId: u.orgId, role: "HR" } });
  for (const h of hrs) await queueMail(u.orgId, h.email, `[Leader Compass] ${u.name}님의 진단 문의`, `${u.name}님이 진단에 대해 문의했습니다. 관리자 화면에서 답해 주세요.`, `${appUrl()}/hr`, { leaderId: u.id });
  redirect("/me?m=" + encodeURIComponent("HR에 보냈어요. 답이 오면 여기에 보입니다."));
}
