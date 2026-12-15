"use client";
// 8칸 단계 표시 + "{N}단계 {이름}" + ? 다시 보기 + 단계 모두 보기 + 단계 설명 카드(처음 들어올 때 자동, 닫으면 본 것으로 저장).
import Link from "next/link";
import { useState } from "react";
import { Sheet } from "./Sheet";
import { EXPLAINERS, EX_FIG } from "@/lib/explainers";
import { markStepSeenAction } from "@/app/me/grow-actions";

export const STEP_NAMES = ["목표 정하기", "관찰하기", "패턴 찾기", "계획 세우기", "자기 계약", "실행·기록", "재발 대비", "유지·종료"];
const ST_LABEL: Record<string, string> = { done: "끝", now: "지금", open: "열림", locked: "잠김" };

export function StepHead({ view, now, states, autoOpen }: { view: number; now: number; states: string[]; autoOpen: boolean }) {
  const [ex, setEx] = useState(autoOpen);
  const [list, setList] = useState(false);
  const name = STEP_NAMES[view - 1];
  const close = () => { if (ex) { setEx(false); void markStepSeenAction(view); } };
  return (
    <>
      <div className="steps" role="img" aria-label={`8단계 중 ${now}단계`}>{states.map((s, i) => <i key={i} className={s === "done" ? "done" : s === "now" ? "now" : ""} />)}</div>
      <div className="step-now t14 q">
        <span className="nm"><span className="strong">{view}단계 {name}</span><button type="button" className="qbtn" aria-label={`${name} 단계 설명 보기`} onClick={() => setEx(true)}><i className="ic s20 i-help" /></button></span>
        <button type="button" className="link" style={{ background: "none", border: 0, font: "inherit", cursor: "pointer", minHeight: 44 }} onClick={() => setList(true)}>단계 모두 보기</button>
      </div>
      <Sheet open={ex} onClose={close} label={`${name} 단계 설명`} className="exs"><ExplainerCards step={view} onClose={close} /></Sheet>
      <Sheet open={list} onClose={() => setList(false)} label="단계 모두 보기">
        <span className="grab" />
        <h2 className="t22">8단계</h2>
        <div className="dlist t14" style={{ borderTop: "var(--line)" }}>
          {STEP_NAMES.map((n, i) => (
            <Link key={n} href={`/me/grow?step=${i + 1}`} onClick={() => setList(false)} style={{ display: "grid", gridTemplateColumns: "1fr auto", padding: "var(--s-12) 0", borderBottom: "var(--line)", textDecoration: "none", color: "inherit", minHeight: 44, alignItems: "center" }}>
              <span className={i + 1 === view ? "strong" : ""}>{i + 1}단계 {n}</span><span className="badge" style={{ background: states[i] === "now" ? "var(--b-50)" : undefined, color: states[i] === "now" ? "var(--b-700)" : undefined }}>{ST_LABEL[states[i]] ?? ""}</span>
            </Link>
          ))}
        </div>
        <button type="button" className="btn lg" onClick={() => setList(false)}>닫기</button>
      </Sheet>
    </>
  );
}

function ExplainerCards({ step, onClose }: { step: number; onClose: () => void }) {
  const ex = EXPLAINERS[step];
  const [k, setK] = useState(1);
  const n = ex.cards.length, c = ex.cards[k - 1];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-16)" }} onKeyDown={(e) => { if (e.key === "ArrowRight" && k < n) setK(k + 1); if (e.key === "ArrowLeft" && k > 1) setK(k - 1); }}>
      <span className="grab" style={{ alignSelf: "center" }} />
      <div className="hd"><span className="t14 sub">{step}단계 {ex.name}</span><span className="r"><span className="t14 sub num" aria-live="polite">{k} / {n}</span><button type="button" className="x" aria-label="설명 닫기" onClick={onClose}><i className="ic i-close" /></button></span></div>
      <div className="pager" style={{ gridTemplateColumns: `repeat(${n},1fr)` }} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i + 1 < k ? "done" : i + 1 === k ? "now" : ""} />)}</div>
      <div className="fig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: EX_FIG[c.fig] }} />
      <div className="txt"><h2 className="t22">{c.title}</h2><p className="t16">{c.body}</p></div>
      {c.dfn && c.dfn.length > 0 && <dl className="dfn t14">{c.dfn.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}
      <div className="eg t14"><b>예</b><span dangerouslySetInnerHTML={{ __html: c.eg }} /></div>
      {c.after && <div dangerouslySetInnerHTML={{ __html: c.after }} />}
      <div className="foot-acts" style={{ display: "grid", gap: "var(--s-12)" }}>
        {k === 1 ? <button type="button" className="btn primary lg wide" onClick={() => setK(2)}>다음</button>
          : <div className="acts2"><button type="button" className="btn lg" onClick={() => setK(k - 1)}>이전</button><button type="button" className="btn primary lg" onClick={() => (k === n ? onClose() : setK(k + 1))}>{k === n ? ex.last : "다음"}</button></div>}
        {k === n && <p className="t12 sub again">단계 이름 옆 ?에서 다시 볼 수 있어요.</p>}
      </div>
    </div>
  );
}
