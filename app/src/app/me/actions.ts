"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireConsentedLeader, requireLeader } from "@/lib/auth";
import { readAnswers } from "@/components/QuestionForm";
import { aiText } from "@/lib/ai";
import { commentText, confirmedDiags, diagText } from "@/lib/diagnostics";
import { CONSENT_VERSION } from "@/lib/consent";
import { queueMail, appUrl } from "@/lib/mail";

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
    db.response.deleteMany({ where: { targetId: t!.id, raterId: null } }),
    db.response.createMany({ data: ans.filter((a) => a.value != null || a.text).map((a) => ({ ...a, targetId: t!.id, raterId: null })) }),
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
    confirmedDiags(u.id),
    commentText(u.orgId, u.id),
    db.chatMessage.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.habit.findFirst({ where: { leaderId: u.id, active: true }, include: { logs: true } }),
  ]);
  const system = `너는 리더 본인이 쓰는 앱 안의 AI 대화 상대다. 정해진 코칭 틀이나 방법론 없이, 리더가 묻는 것에 챗봇처럼 자유롭게 답한다.
규칙
- 존댓말로, ${u.name}님에게 직접 말하듯 쓴다. 질문의 길이와 성격에 맞춰 짧게 또는 길게 답한다. 정해진 구성이나 소제목을 쓰지 않는다.
- 어떤 질문이든 답한다. 아래 "받은 진단"과 JD가 질문과 관련 있으면 그 내용을 근거로 이 사람에게 맞춰 답하고, 관련 없으면 억지로 끌어오지 않는다.
- 이 리더가 받지 않은 진단에 대해서는 추측하지 않는다. 다른 진단을 더 받으라고 권하지 않는다.
- 진단 회사의 해석 매뉴얼이나 일반적인 유형 설명을 끌어오지 않고, 요약에 적힌 내용 안에서만 해석한다.
- 마크다운 기호(#, **, 표)는 쓰지 않는다.
- 맨 끝 줄에 "근거: " 뒤로 실제로 근거로 쓴 진단 이름을 위 목록에 적힌 그대로 쉼표로 적는다. JD를 썼으면 "JD"도 적는다. 아무것도 안 썼으면 "근거: 없음".
- 진단 결과는 육성 목적이다. 인사 평가, 의학·법률 판단은 하지 않는다. 자해·위기 신호가 보이면 대화를 멈추고 전문 상담을 안내한다.

리더: ${u.name} / ${u.title}
${u.org.useJd && u.jd ? `직무기술서(JD): ${u.jd}` : ""}
${u.org.leaderPrinciples ? `회사가 리더에게 바라는 점: ${u.org.leaderPrinciples}` : ""}
${diagText(ds)}
${cmt}
${habit ? `지금 90일 행동 과제: "${habit.oldB}" → "${habit.newB}", 기록 ${habit.logs.length}일, 성공 ${habit.logs.filter((l) => l.status === "s").length}일` : ""}`;
  const convo = hist.reverse().map((m) => `${m.role === "me" ? "리더" : "코치"}: ${m.text}`).join("\n\n");
  const a = await aiText(system, `지금까지의 대화\n${convo}\n\n리더의 마지막 질문에 답하세요.`, 1400);
  await db.chatMessage.create({ data: { leaderId: u.id, role: "bot", logged: u.org.chatLogging, text: a ?? "지금은 AI 코치에 연결할 수 없습니다. 잠시 뒤 다시 물어봐 주세요. 계속 안 되면 HR 담당자에게 알려 주세요." } });
  revalidatePath("/me/coach");
}

export async function startHabit(f: FormData) {
  const u = await requireConsentedLeader();
  await db.habit.updateMany({ where: { leaderId: u.id, active: true }, data: { active: false } });
  await db.habit.create({ data: { leaderId: u.id, oldB: s(f, "old"), newB: s(f, "nw"), metric: s(f, "metric") } });
  redirect("/me/grow");
}

// 버튼별 상태는 bind로 넘긴다(폼 제출 버튼의 name/value가 서버 액션에 실리지 않는 경우가 있어서).
export async function logHabitAs(status: string, f: FormData) {
  f.set("status", status);
  return logHabit(f);
}

export async function logHabit(f: FormData) {
  const u = await requireConsentedLeader();
  const h = await db.habit.findFirst({ where: { id: s(f, "id"), leaderId: u.id } });
  if (!h) return;
  const day = Math.floor((Date.now() - h.startedAt.getTime()) / 864e5) + 1;
  const status = ["s", "f", "n"].includes(s(f, "status")) ? s(f, "status") : "n";
  await db.habitLog.upsert({ where: { habitId_day: { habitId: h.id, day } }, create: { habitId: h.id, day, status, note: s(f, "note") }, update: { status, ...(f.has("note") ? { note: s(f, "note") } : {}) } });
  revalidatePath("/me/grow");
  revalidatePath("/me");
}

export async function stopHabit(f: FormData) {
  const u = await requireConsentedLeader();
  await db.habit.updateMany({ where: { id: s(f, "id"), leaderId: u.id }, data: { active: false } });
  redirect("/me/grow");
}

export async function askHR(f: FormData) {
  const u = await requireConsentedLeader();
  const text = s(f, "text").slice(0, 1000);
  if (!text) redirect("/me");
  await db.inquiry.create({ data: { orgId: u.orgId, leaderId: u.id, text } });
  const hrs = await db.user.findMany({ where: { orgId: u.orgId, role: "HR" } });
  for (const h of hrs) await queueMail(u.orgId, h.email, `[Leader Compass] ${u.name}님의 진단 문의`, `${u.name}님이 진단에 대해 문의했습니다. 관리자 화면에서 답해 주세요.`, `${appUrl()}/hr`);
  redirect("/me?m=" + encodeURIComponent("HR에 보냈어요. 답이 오면 여기에 보입니다."));
}
