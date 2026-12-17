"use client";
// 장면 적기(ABC): 언제, 계기(A), 한 행동(B), 바로 생긴 일(C). 칩은 이 리더가 전에 쓴 문장만(은행·진단 문장 없음). 감정만 적으면 힌트(막지 않음).
import Link from "next/link";
import { useState } from "react";
import { HelpLabel } from "./FieldHelp";
import { AForm, FieldErr, Submit } from "./AForm";
import { addAbcAction } from "@/app/me/grow-actions";

const WHEN = [["am", "오전"], ["pm", "오후"], ["eve", "저녁"]];
export function AbcForm({ habitId, chips, running, after }: { habitId: string; chips: { a: string[]; b: string[]; c: string[] }; running: boolean; after?: string }) {
  const [n, setN] = useState(0);
  const [v, setV] = useState({ a: "", b: "", c: "" });
  const [hint, setHint] = useState(false);
  const [saved, setSaved] = useState(false);
  const f = (k: "a" | "b" | "c") => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const L = { a: ["A 무엇이 계기였나요", "시간·사람·장소"], b: ["B 실제로 무엇을 했나요", ""], c: ["C 바로 뒤에 무슨 일이 있었나요", ""] } as const;
  return (
    <AForm key={n} action={addAbcAction} after={(r) => { setHint(!!r.emotionOnly); setSaved(true); setV({ a: "", b: "", c: "" }); setN((x) => x + 1); }} className="form" style={{ marginTop: "var(--s-16)" }}>
      {saved && <p className="okbox t14" role="status">장면을 남겼어요.{hint ? " 그때 어떤 장면이었나요? 누가, 언제, 어디서였는지 적으면 패턴이 더 잘 보여요." : ""}</p>}
      <input type="hidden" name="id" value={habitId} />
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <HelpLabel k="when" as="legend" name="언제였나요" className="lb"><span style={{ fontSize: "var(--t-14)", fontWeight: "var(--w-strong)" }}>언제였나요 <span className="req">필수</span></span></HelpLabel>
        <div className="kind" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
          {WHEN.map(([k, l]) => <label key={k} style={{ display: "block" }}><input type="radio" name="when" value={k} style={{ position: "absolute", opacity: 0 }} /><span className="btn" style={{ width: "100%", height: "var(--touch)" }} onClick={(e) => (e.currentTarget.previousElementSibling as HTMLInputElement).click()}>{l}</span></label>)}
        </div>
        <FieldErr name="when" />
      </fieldset>
      {(["a", "b", "c"] as const).map((k) => (
        <div className="field" key={k}>
          <HelpLabel k={k} name={L[k][0]} htmlFor={`abc-${k}`}>{L[k][0]} <span className="req">필수</span>{L[k][1] && <span className="opt-l">{L[k][1]}</span>}</HelpLabel>
          <input id={`abc-${k}`} className="inp" name={k} maxLength={300} {...f(k)} />
          {chips[k].length > 0 && <div className="exl">{chips[k].map((c) => <button key={c} type="button" className="exchip" onClick={() => setV({ ...v, [k]: c })}>{c}</button>)}</div>}
          <FieldErr name={k} />
        </div>
      ))}
      <div className="field"><HelpLabel k="later" name="나중에 생길 일" htmlFor="later">나중에 생길 일 <span className="opt-l">선택</span></HelpLabel><input id="later" className="inp" name="later" maxLength={300} /></div>
      {running && (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <HelpLabel k="nextChange" as="legend" name="다음에 바꿀 것" className="lb"><span style={{ fontSize: "var(--t-14)", fontWeight: "var(--w-strong)" }}>다음에 바꿀 것 <span className="opt-l">선택</span></span></HelpLabel>
          <div className="kind">{[["A", "계기(A)"], ["C", "결과(C)"]].map(([k, l]) => <label key={k} style={{ display: "block" }}><input type="radio" name="nextChange" value={k} style={{ position: "absolute", opacity: 0 }} /><span className="btn" style={{ width: "100%", height: "var(--touch)" }} onClick={(e) => (e.currentTarget.previousElementSibling as HTMLInputElement).click()}>{l}</span></label>)}</div>
        </fieldset>
      )}
      <div style={{ display: "grid", gap: "var(--s-8)" }}>
        <Submit>장면 남기기</Submit>
        {after && <Link className="btn lg wide" href="/me">나중에 적기</Link>}
      </div>
    </AForm>
  );
}
