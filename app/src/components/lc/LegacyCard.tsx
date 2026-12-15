"use client";
// 이전 방식으로 시작한 계획이 있는 리더에게: 8단계로 이어 하거나 다른 행동을 고른다. 기록은 지워지지 않는다.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changePlanAction } from "@/app/me/grow-actions";

export function LegacyCard({ oldB, newB, metric, habitId }: { oldB: string; newB: string; metric: string; habitId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (same: boolean) => start(async () => {
    const fd = new FormData(); fd.set("id", habitId);
    const r = await changePlanAction(fd);
    if (!r.ok) { setErr(r.error); return; }
    router.push(same ? `/me/grow/goal?old=${encodeURIComponent(oldB)}&nw=${encodeURIComponent(newB)}&metric=${encodeURIComponent(metric)}` : "/me/grow");
  });
  return (
    <section className="prop" aria-labelledby="lg" style={{ marginTop: "var(--s-16)" }}>
      <h1 id="lg" className="t22">성장 계획이 8단계로 바뀌었어요</h1>
      <p className="t16">지금 하고 있는 행동: <span className="strong">{newB}</span></p>
      <p className="t14 sub">지난 기록은 그대로 남아요. 관찰부터 유지까지 8단계로 이어서 할 수 있어요.</p>
      <div style={{ display: "grid", gap: "var(--s-8)" }}>
        <button type="button" className="btn primary lg" disabled={pending} onClick={() => go(true)}>같은 행동으로 8단계 시작</button>
        <button type="button" className="btn lg" disabled={pending} onClick={() => go(false)}>다른 행동 고르기</button>
      </div>
      {err && <p className="t14 errtxt" role="alert">{err}</p>}
    </section>
  );
}
