"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { readAnswers } from "@/components/QuestionForm";

export async function submitRater(f: FormData) {
  const t = String(f.get("token") ?? "");
  const r = await db.rater.findUnique({ where: { token: t }, include: { target: { include: { survey: { include: { questions: true } } } } } });
  if (!r || r.submittedAt || r.target.survey.status !== "LIVE") redirect(`/r/${t}`);
  const ans = readAnswers(f, r!.target.survey.questions);
  if (ans.some((a, i) => !r!.target.survey.questions[i].open && a.value == null)) redirect(`/r/${t}?e=1`);
  await db.$transaction([
    db.response.createMany({ data: ans.filter((a) => a.value != null || a.text).map((a) => ({ ...a, targetId: r!.targetId, raterId: r!.id })) }),
    db.rater.update({ where: { id: r!.id }, data: { submittedAt: new Date() } }),
  ]);
  redirect(`/r/${t}`);
}
