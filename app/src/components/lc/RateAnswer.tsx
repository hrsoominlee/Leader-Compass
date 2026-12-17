"use client";
// AI 답 평가(docs/design/2026-12-16-coach-feedback.md 2절). 서버에는 답 id와 평가·이유 코드만 간다.
import { useRef, useState, useTransition } from "react";
import { rateChat } from "@/app/me/actions";

type R = "up" | "down" | null;
const REASONS = [
  ["fit", "내 상황과 안 맞아요"], ["long", "너무 길어요"], ["generic", "너무 일반적이에요"], ["diag", "진단 해석이 틀려요"], ["offtopic", "질문과 다른 답이에요"],
] as const;

export function RateAnswer({ id, initial, initialReasons = [], first }: { id: string; initial: R; initialReasons?: string[]; first: boolean }) {
  const [r, setR] = useState<R>(initial);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [sent, setSent] = useState<string[]>(initialReasons);
  const [msg, setMsg] = useState<string>("");
  const [err, setErr] = useState<null | (() => void)>(null);
  const [, start] = useTransition();
  const downRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLHeadingElement>(null);

  const save = (next: R, reasons: string[], prev: R, after?: () => void) => {
    setErr(null);
    start(async () => {
      const res = await rateChat(id, next ?? "none", reasons).catch(() => ({ ok: false }));
      if (!res.ok) { setR(prev); setOpen(false); setMsg(""); setErr(() => () => { setR(next); save(next, reasons, prev, after); }); return; }
      after?.();
    });
  };

  const click = (v: "up" | "down") => {
    const prev = r;
    const next: R = r === v ? null : v;
    setR(next); setSent([]); setPick([]);
    if (next === "down") { setOpen(true); setMsg(""); setTimeout(() => whyRef.current?.focus(), 0); }
    else setOpen(false);
    if (next === "up") setMsg(first ? "고마워요. HR에는 대화 없이 비율만 가요." : "");
    if (next === null) setMsg("");
    save(next, [], prev);
  };

  const send = () => {
    const rs = pick;
    save("down", rs, "down", () => { setSent(rs); setOpen(false); setTimeout(() => downRef.current?.focus(), 0); });
  };
  const label = (c: string) => REASONS.find(([k]) => k === c)?.[1] ?? c;

  return (
    <div className="rate">
      <div className="fb" role="group" aria-label="이 답 평가">
        <button type="button" aria-pressed={r === "up"} onClick={() => click("up")}><span>도움이 됐어요</span></button>
        <button type="button" ref={downRef} aria-pressed={r === "down"} onClick={() => click("down")}><span>아쉬워요</span></button>
      </div>
      {open && (
        <section className="why" aria-labelledby={`why-${id}`}>
          <h4 id={`why-${id}`} tabIndex={-1} ref={whyRef}>어떤 점이 아쉬웠나요?</h4>
          <div className="chips">
            {REASONS.map(([k, t]) => (
              <button type="button" key={k} aria-pressed={pick.includes(k)} onClick={() => setPick((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}><span>{t}</span></button>
            ))}
          </div>
          <p className="lock">고른 이유는 답 품질을 고치는 데만 쓰고 HR에는 보이지 않아요.</p>
          <div className="acts">
            <button type="button" className="btn primary" disabled={!pick.length} onClick={send}>보내기</button>
            <button type="button" className="btn" onClick={() => { setOpen(false); downRef.current?.focus(); }}>건너뛰기</button>
          </div>
        </section>
      )}
      {!open && r === "down" && sent.length > 0 && <p className="rmsg" role="status">의견을 보냈어요: {sent.map(label).join(", ")}</p>}
      {msg && <p className="rmsg" role="status">{msg}</p>}
      {err && <p className="rmsg bad" role="alert">평가를 보내지 못했어요. <button type="button" className="lnk" onClick={err}>다시 보내기</button></p>}
    </div>
  );
}
