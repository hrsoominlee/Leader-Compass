"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireLeader } from "@/lib/auth";
import { readAnswers } from "@/components/QuestionForm";
import { aiText } from "@/lib/ai";
import { leaderProfile, profileText } from "@/lib/profile";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function consent() {
  const u = await requireLeader();
  await db.user.update({ where: { id: u.id }, data: { consentAt: new Date() } });
  redirect("/me");
}

export async function submitSelf(f: FormData) {
  const u = await requireLeader();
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
  const u = await requireLeader();
  const q = s(f, "q").slice(0, 2000);
  if (!q) return;
  await db.chatMessage.create({ data: { leaderId: u.id, role: "me", text: q, logged: u.org.chatLogging } });
  const [p, hist, habit] = await Promise.all([
    leaderProfile(u.id),
    db.chatMessage.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.habit.findFirst({ where: { leaderId: u.id, active: true }, include: { logs: true } }),
  ]);
  const system = `너는 리더 본인이 쓰는 리더십 코칭 앱의 AI 코치다. 아래 리더 데이터만을 근거로 이 사람에게 맞춘 코칭을 한다.
규칙
- 존댓말로, ${u.name}님에게 직접 말하듯 쓴다.
- 데이터의 구체적인 점수나 코멘트를 1~3개 근거로 들고, 누구에게나 할 수 있는 일반론은 쓰지 않는다. 데이터가 없으면 그 사실을 짧게 말하고 상황 질문으로 돕는다.
- 구성: 상황을 이 사람의 패턴과 연결하는 1~2문장, 바로 할 행동 2~4개(번호), "이렇게 말해 보세요:" 한두 문장, "피할 것:" 한 개.
- 마크다운 기호(#, **, 표, -)는 쓰지 않는다. 450~750자.
- 결과는 육성 목적이다. 인사 평가, 의학·법률 판단은 하지 않는다. 자해·위기 신호가 보이면 코칭을 멈추고 전문 상담을 안내한다.

리더: ${u.name} / ${u.title}
${u.org.useJd && u.jd ? `직무기술서(JD): ${u.jd}` : ""}
${u.org.leaderPrinciples ? `회사가 리더에게 바라는 점: ${u.org.leaderPrinciples}` : ""}
${profileText(p)}
${habit ? `지금 90일 행동 과제: "${habit.oldB}" → "${habit.newB}", 기록 ${habit.logs.length}일, 성공 ${habit.logs.filter((l) => l.status === "s").length}일` : ""}`;
  const convo = hist.reverse().map((m) => `${m.role === "me" ? "리더" : "코치"}: ${m.text}`).join("\n\n");
  const a = await aiText(system, `지금까지의 대화\n${convo}\n\n리더의 마지막 질문에 답하세요.`, 1400);
  await db.chatMessage.create({ data: { leaderId: u.id, role: "bot", logged: u.org.chatLogging, text: a ?? "지금은 AI 코치에 연결할 수 없습니다. 잠시 뒤 다시 물어봐 주세요. 계속 안 되면 HR 담당자에게 알려 주세요." } });
  revalidatePath("/me/coach");
}

export async function startHabit(f: FormData) {
  const u = await requireLeader();
  await db.habit.updateMany({ where: { leaderId: u.id, active: true }, data: { active: false } });
  await db.habit.create({ data: { leaderId: u.id, oldB: s(f, "old"), newB: s(f, "nw"), metric: s(f, "metric") } });
  redirect("/me/grow");
}

export async function logHabit(f: FormData) {
  const u = await requireLeader();
  const h = await db.habit.findFirst({ where: { id: s(f, "id"), leaderId: u.id } });
  if (!h) return;
  const day = Math.floor((Date.now() - h.startedAt.getTime()) / 864e5) + 1;
  const status = ["s", "f", "n"].includes(s(f, "status")) ? s(f, "status") : "n";
  await db.habitLog.upsert({ where: { habitId_day: { habitId: h.id, day } }, create: { habitId: h.id, day, status, note: s(f, "note") }, update: { status, note: s(f, "note") } });
  revalidatePath("/me/grow");
}

export async function stopHabit(f: FormData) {
  const u = await requireLeader();
  await db.habit.updateMany({ where: { id: s(f, "id"), leaderId: u.id }, data: { active: false } });
  redirect("/me/grow");
}
