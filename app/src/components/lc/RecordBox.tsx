"use client";
// 오늘(또는 어제) 기록 버튼. 일 기록(3칸) / 횟수 기록(+1·−1·상황 없었어요) × 관찰 / 실행 × 홈(진한 카드) / 성장 계획(밝은 묶음).
// 기록은 서버 액션 recordAction이 저장하고, 결과(횟수·점수·칭찬 한 줄)로 화면과 토스트를 바꾼다. 칭찬 토스트는 실행 중 했어요(+1)에만.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordAction } from "@/app/me/grow-actions";
import { Toast, useToast } from "./Toast";

type Counts = { done: number; miss: number; none: boolean };
type Op = "done" | "miss" | "none" | "done-1" | "miss-1";
const LAB = {
  obsDay: ["새 행동이\n나왔어요", "예전처럼\n했어요", "상황\n없었어요"], runDay: ["했어요", "못 했어요", "상황 없었어요"],
  obsCount: ["새 행동", "예전처럼"], runCount: ["했어요", "못 했어요"],
};
const stat = (c: Counts) => (c.done > 0 ? 0 : c.miss > 0 ? 1 : c.none ? 2 : -1);

export function RecordBox({ habitId, mode, phase, variant, counts, ydayCounts, ydayLabel, points, legacy }: {
  habitId: string; mode: "day" | "count"; phase: "obs" | "run"; variant: "hero" | "light";
  counts: Counts; ydayCounts?: Counts; ydayLabel?: string; points: number | null; legacy?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [today, setToday] = useState(counts);
  const [yday, setYday] = useState(ydayCounts ?? { done: 0, miss: 0, none: false });
  const [open, setOpen] = useState(false);
  const [pts, setPts] = useState(points);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, show] = useToast();
  const run = phase === "run";

  const press = (which: "today" | "yesterday", op: Op) => {
    if (pending) return;
    setErr(null);
    const fd = new FormData(); fd.set("id", habitId); fd.set("which", which);
    start(async () => {
      const r = await recordAction(op, fd);
      if (!r.ok) { setErr(r.error); return; }
      const c = { done: r.done, miss: r.miss, none: r.none };
      (which === "today" ? setToday : setYday)(c);
      if (r.points != null) setPts(r.points);
      if (which === "today") {
        if (r.gained > 0 && run) { setMsg(`오늘 기록: ${mode === "day" ? "했어요" : `했어요 ${c.done}번`} · +1점, 지금 ${r.points}점`); show({ text: r.praise ? `"${r.praise.replace(/^"|"$/g, "")}"` : "기록했어요", plus: "+1점", praise: !!r.praise }); }
        else {
          setMsg(null);
          if (mode === "count" && op === "miss") show({ text: run ? "못 했어요 +1" : "예전처럼 +1", link: { href: "/me/grow/scene?after=" + (run ? "miss" : "old"), label: "장면 적기" } });
          else if (op === "done-1" || op === "miss-1") show({ text: "고쳤어요" });
          else show({ text: "기록했어요" });
        }
        if (mode === "day" && op === "miss") { router.push("/me/grow/scene?after=" + (run ? "miss" : "old")); return; }
      } else show({ text: "어제 기록을 남겼어요" });
      router.refresh();
    });
  };

  const hero = variant === "hero";
  const btnCls = hero ? (phase === "obs" ? "rec two" : "rec") : "recL";
  const dayBtns = (which: "today" | "yesterday", c: Counts) => {
    const labs = run ? LAB.runDay : LAB.obsDay;
    const ops: Op[] = ["done", "miss", "none"];
    return (
      <div className="rec3" role="group" aria-label={which === "today" ? "오늘 기록" : "어제 기록"}>
        {labs.map((l, i) => (
          <button key={i} type="button" className={`${btnCls}${!hero && stat(c) === i ? " on" : ""}`} aria-pressed={stat(c) === i} disabled={pending} onClick={() => press(which, ops[i])}>
            {l.split("\n").map((t, j) => <span key={j}>{j > 0 && <br />}{t}</span>)}
          </button>
        ))}
      </div>
    );
  };
  const countBtns = (which: "today" | "yesterday", c: Counts) => {
    const labs = run ? LAB.runCount : LAB.obsCount;
    const vals = [c.done, c.miss], ops: [Op, Op][] = [["done-1", "done"], ["miss-1", "miss"]];
    return (
      <>
        <div className={hero ? "cnt" : "cntL"}>
          {labs.map((l, i) => (
            <div className="col" key={l}>
              <span className={hero ? "t14 strong lab" : "t14 strong"}>{l}</span>
              <span className="n" aria-label={`${which === "today" ? "오늘" : "어제"} ${l} ${vals[i]}번`}>{vals[i]}</span>
              <div className="bt"><button type="button" className="minus" aria-label={`${l} 1 빼기`} disabled={pending || vals[i] === 0} onClick={() => press(which, ops[i][0])}>−1</button><button type="button" className="plus" aria-label={`${l} 1 더하기`} disabled={pending} onClick={() => press(which, ops[i][1])}>+1</button></div>
            </div>
          ))}
        </div>
        <button type="button" className={hero ? "none t14" : "recL"} style={hero ? undefined : { height: "var(--touch)" }} disabled={pending || c.done + c.miss > 0} onClick={() => press(which, "none")} aria-pressed={c.none && c.done + c.miss === 0}>{c.none && c.done + c.miss === 0 ? "오늘은 상황 없었어요 ✓" : "오늘은 상황 없었어요"}</button>
        {!hero && c.done + c.miss > 0 && <p className="t12 sub">오늘 센 횟수가 있어서 고를 수 없어요.</p>}
      </>
    );
  };
  const controls = (which: "today" | "yesterday", c: Counts) => (mode === "day" ? dayBtns(which, c) : countBtns(which, c));

  return (
    <>
      {controls("today", today)}
      {msg && !hero && <p className="t14" role="status">{msg}</p>}
      {err && <p className="t14 errtxt" role="alert"><i className="ic s20 i-alert" />{err}</p>}
      {!hero && ydayLabel && !legacy && (
        <div>
          <div className="yday t14">
            <span><span className="strong">{ydayLabel}</span> <span className="sub">{stat(yday) >= 0 || yday.done + yday.miss > 0 ? "기록했어요" : "비어 있어요"}</span></span>
            <button type="button" className="link" style={{ background: "none", border: 0, font: "inherit", cursor: "pointer", minHeight: 44 }} onClick={() => setOpen(!open)}>{open ? "닫기" : stat(yday) >= 0 ? "바꾸기" : "어제 기록하기"}</button>
          </div>
          {open && <div style={{ display: "grid", gap: "var(--s-8)", marginTop: "var(--s-8)" }}>{controls("yesterday", yday)}</div>}
        </div>
      )}
      <Toast t={toast} />
    </>
  );
}
