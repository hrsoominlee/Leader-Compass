"use client";
// 홈: 마친 뒤 확인 카드("요즘도 이어지고 있나요?"). 흔들렸어요 → 같은 계획 다시 시작(진행 중인 계획이 없을 때만).
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { answerCheckAction } from "@/app/me/grow-actions";

export function CheckCard({ checkId, round, newB, endedLabel, busy }: { checkId: string; round: number; newB: string; endedLabel: string; busy: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [wob, setWob] = useState<null | { canRestart: boolean }>(null);
  const [hidden, setHidden] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (hidden) return null;
  const answer = (a: "KEEP" | "SHAKY") => start(async () => {
    const fd = new FormData(); fd.set("checkId", checkId);
    const r = await answerCheckAction(a, fd);
    if (!r.ok) { setErr(r.error); return; }
    if (a === "KEEP") { setHidden(true); router.refresh(); } else setWob({ canRestart: r.canRestart });
  });
  return (
    <section className="hero" aria-labelledby="chk">
      <div className="meta t14"><span className="strong">마친 뒤 확인</span><span className="num" aria-label={`4주, 8주, 12주 중 ${round * 4}주`}>{[4, 8, 12].map((w, i) => <span key={w}>{i > 0 && " · "}{w === round * 4 ? <b style={{ color: "var(--n-0)" }}>{w}주</b> : `${w}주`}</span>)}</span></div>
      <p className="t14 sit" style={{ marginTop: "var(--s-8)" }}>{endedLabel}에 마친 계획</p>
      <p className="t16" style={{ color: "var(--n-0)" }}>{newB}</p>
      {!wob ? (
        <>
          <h1 id="chk" className="t22 ask" style={{ marginTop: "var(--s-16)" }}>요즘도 이어지고 있나요?</h1>
          <div className="rec2"><button type="button" className="rec" disabled={pending} onClick={() => answer("KEEP")}>이어지고 있어요</button><button type="button" className="rec" disabled={pending} onClick={() => answer("SHAKY")}>흔들렸어요</button></div>
          <p className="t12 sit" style={{ marginTop: "var(--s-4)" }}>답은 나만 봐요. 점수나 HR 집계에 들어가지 않아요.</p>
        </>
      ) : (
        <>
          <h1 id="chk" className="t22 ask" style={{ marginTop: "var(--s-16)" }}>한 번 흔들린 것은 계획을 다시 꺼낼 때라는 신호예요</h1>
          {wob.canRestart || !busy ? <p className="t14 sit">지난 계획을 그대로 옮겨 와 관찰 없이 바로 시작해요.</p> : <p className="t14 sit">지금 계획을 마친 뒤 다시 시작할 수 있어요.</p>}
          <div className="rec2">
            {wob.canRestart ? <Link className="rec" style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }} href={`/me/grow/restart?check=${checkId}`}>같은 계획 다시 시작</Link> : <span />}
            <button type="button" className="rec ghost" onClick={() => { setHidden(true); router.refresh(); }}>괜찮아요</button>
          </div>
        </>
      )}
      {err && <p className="t14 sit" role="alert">{err}</p>}
    </section>
  );
}
