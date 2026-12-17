"use client";
// S3 패턴 확정: 내 관찰 기록에서 대표 계기·행동·바로 생긴 일을 고르고, 행동 사슬(3~6고리)에서 끊을 고리와 대신 할 행동을 정한다.
import { useState } from "react";
import { HelpLabel } from "./FieldHelp";
import { AForm, FieldErr, Submit } from "./AForm";
import { confirmPatternAction } from "@/app/me/grow-actions";

type Init = { a: string; b: string; c: string; chain: string[]; breakAt: number | null; breakAction: string };
export function PatternForm({ habitId, opts, init }: { habitId: string; opts: { a: string[]; b: string[]; c: string[] }; init: Init }) {
  const [a, setA] = useState(init.a), [b, setB] = useState(init.b);
  const [chain, setChain] = useState<string[]>(init.chain.length >= 3 ? init.chain : [init.a, "", init.b].map((x) => x ?? ""));
  const [at, setAt] = useState<number | null>(init.breakAt);
  const set = (i: number, v: string) => setChain(chain.map((x, j) => (j === i ? v : x)));
  return (
    <AForm action={confirmPatternAction} redirect="/me/grow?step=4" className="form">
      <input type="hidden" name="id" value={habitId} /><input type="hidden" name="breakAt" value={at == null || !chain[at]?.trim() ? "-1" : chain.slice(0, at + 1).filter((x) => x.trim()).length - 1} />
      {chain.map((c, i) => c.trim() && <input key={i} type="hidden" name="chain" value={c} />)}
      {(["a", "b", "c"] as const).map((k) => {
        const [lab, hint, val, setV] = k === "a" ? ["대표 계기(A)", "행동 바로 앞에 있던 일", a, setA] : k === "b" ? ["대표 행동(B)", "내가 한 행동", b, setB] : ["그 행동을 붙잡는 바로 생긴 일(C)", "행동 바로 뒤에 실제로 생긴 일", init.c, null] as const;
        return (
          <div className="field" key={k}>
            <HelpLabel k={k === "a" ? "pA" : k === "b" ? "pB" : "pC"} name={lab} htmlFor={`p-${k}`}><span className="ab">{k.toUpperCase()}</span>{lab} <span className="req">필수</span></HelpLabel>
            <input id={`p-${k}`} className="inp" name={k} list={`dl-${k}`} {...(setV ? { value: val as string, onChange: (e) => (setV as (v: string) => void)(e.target.value) } : { defaultValue: val as string })} maxLength={200} autoComplete="off" />
            <datalist id={`dl-${k}`}>{opts[k].map((x) => <option key={x} value={x} />)}</datalist>
            <span className="t12 sub">{hint}</span>
          </div>
        );
      })}
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <HelpLabel k="chain" as="legend" name="행동 사슬" className="lb"><span style={{ fontSize: "var(--t-14)", fontWeight: "var(--w-strong)" }}>행동 사슬 <span className="req">고리 3개 이상</span></span></HelpLabel>
        <p className="t14 sub">예전 행동까지 이어지는 일을 순서대로 적고, 끊을 고리 하나를 골라요. 앞쪽 고리에서 끊을수록 쉬워요.</p>
        {chain.map((c, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--s-8)", alignItems: "center" }}>
            <input className="inp" aria-label={`고리 ${i + 1}`} value={c} onChange={(e) => set(i, e.target.value)} maxLength={200} />
            <label className="check" style={{ minHeight: "var(--touch)", paddingTop: 0, alignItems: "center", gap: "var(--s-8)" }}><input type="radio" checked={at === i} onChange={() => setAt(i)} /><span className="bx" style={{ borderRadius: "50%" }} /><span className="t14">끊기</span></label>
          </div>
        ))}
        <div style={{ display: "flex", gap: "var(--s-8)" }}>
          <button type="button" className="btn" disabled={chain.length >= 6} onClick={() => setChain([...chain.slice(0, -1), "", chain[chain.length - 1]])}>고리 추가</button>
          {chain.length > 3 && <button type="button" className="btn text" onClick={() => { setChain(chain.slice(0, -1)); if (at != null && at >= chain.length - 1) setAt(null); }}>마지막 고리 빼기</button>}
        </div>
        <FieldErr name="chain" /><FieldErr name="breakAt" />
      </fieldset>
      <div className="field"><HelpLabel k="pBreak" name="그 고리에서 대신 할 행동" htmlFor="breakAction">그 고리에서 대신 할 행동 <span className="req">필수</span></HelpLabel>
        <input id="breakAction" className="inp" name="breakAction" defaultValue={init.breakAction} maxLength={200} /><FieldErr name="breakAction" /></div>
      <Submit>패턴 확정</Submit>
    </AForm>
  );
}
