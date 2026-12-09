"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { pulseInvite, PULSE_QUESTIONS } from "@/lib/pulse";

export async function submitPulse(f: FormData) {
  const t = String(f.get("token") ?? "").slice(0, 100);
  const r = await pulseInvite(t);
  if (r.state !== "open") redirect(`/p/${t}`);
  const vals = PULSE_QUESTIONS.map((_, i) => Number(f.get(`v${i + 1}`)));
  if (vals.some((v) => !(v >= 1 && v <= 5))) redirect(`/p/${t}?e=1`);
  const inv = r.inv!;
  // 응답은 회차에만 붙이고 응답자와 잇지 않는다. 같은 링크로 두 번 내지 못하게 submittedAt이 비어 있을 때만 기록한다.
  await db.$transaction(async (tx) => {
    const u = await tx.pulseInvite.updateMany({ where: { id: inv.id, submittedAt: null }, data: { submittedAt: new Date() } });
    if (u.count !== 1) return;
    await tx.pulseAnswer.createMany({ data: vals.map((value, i) => ({ roundId: inv.roundId, q: i + 1, value })) });
  });
  redirect(`/p/${t}`);
}
