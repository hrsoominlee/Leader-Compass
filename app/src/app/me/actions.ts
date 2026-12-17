"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireConsentedLeader, requireLeader } from "@/lib/auth";
import { readAnswers } from "@/components/QuestionForm";
import { aiCall } from "@/lib/ai";
import { chatGate, withAi } from "@/lib/ai-limits";

import { citedAnswer, commentText } from "@/lib/diagnostics";
import { leaderDiagnostics } from "@/lib/diag-scores";
import { factsOf, structuredDiagText } from "@/lib/diag-text";
import { coachSystem, coachUser, finishCoachReply, habitLine } from "@/lib/coach";
import { CONSENT_VERSION } from "@/lib/consent";
import { queueMail, appUrl } from "@/lib/mail";
import { changePlan, record } from "@/lib/growth";
import { CHAT_FALLBACK, rateAnswer, type Rating } from "@/lib/chat-feedback";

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
  // 사용 한도·연달아 보내기 확인(lib/ai-limits.ts). 막히면 질문을 저장하지 않고 이유를 보여 준다.
  const gate = await chatGate(u);
  if (!gate.ok) redirect("/me/coach?m=" + encodeURIComponent(gate.reason));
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
  // 연결 실패 안내문은 대화 맥락에서 뺀다(AI가 그 문장을 따라 하지 않게).
  const convo = hist.reverse().filter((m) => m.text !== CHAT_FALLBACK).map((m) => `${m.role === "me" ? "리더" : "코치"}: ${m.text}`).join("\n\n");
  // 답은 인용 검사기로 거른다(확정 점수 표에 없는 숫자·받지 않은 진단을 인용한 문장은 다시 만들거나 지움).
  // max_tokens: 생각 토큰도 여기서 센다. 길게 답해 달라는 요청에도 잘리지 않게 넉넉히(쓴 만큼만 과금).
  const { text: a } = await withAi({ orgId: u.orgId, userId: u.id, kind: "chat" }, () => citedAnswer(async (note) => {
    const r = await aiCall(system, coachUser(convo) + note, 6000);
    return r.text ? finishCoachReply(r.text, { truncated: r.truncated, diagNames: ds.map((d) => d.name), jd: u.org.useJd ? u.jd : "" }) : null;
  }, factsOf(ds)));
  await db.chatMessage.create({ data: { leaderId: u.id, role: "bot", logged: u.org.chatLogging, text: a ?? CHAT_FALLBACK } });
  revalidatePath("/me/coach");
  redirect("/me/coach"); // 앞서 보인 한도 안내(?m=)를 지운다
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

// AI 답 평가. 화면(RateAnswer)이 직접 부르고 결과만 돌려받는다(페이지 이동 없음).
export async function rateChat(messageId: string, rating: Rating, reasons: string[] = []) {
  const u = await requireLeader();
  if (!["up", "down", "none"].includes(rating) || typeof messageId !== "string") return { ok: false };
  return { ok: await rateAnswer(u, messageId, rating, Array.isArray(reasons) ? reasons.slice(0, 5).map(String) : []) };
}
