"use client";
// 같은 이름의 입력 칸 여러 개(서버는 getAll로 읽는다). 칸 추가·빼기.
import { useState } from "react";
export function ListField({ name, init, min = 1, max = 8, placeholder, addLabel = "칸 추가", label, suggestions }: { name: string; init: string[]; min?: number; max?: number; placeholder?: string; addLabel?: string; label: string; suggestions?: string[] }) {
  const [v, setV] = useState<string[]>(init.length ? init : Array(min).fill(""));
  const lid = `ls-${name}`;
  return (
    <div style={{ display: "grid", gap: "var(--s-8)" }}>
      {v.map((x, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: v.length > min ? "1fr auto" : "1fr", gap: "var(--s-8)" }}>
          <input className="inp" name={name} aria-label={`${label} ${i + 1}`} value={x} maxLength={200} placeholder={placeholder} list={suggestions?.length ? lid : undefined} onChange={(e) => setV(v.map((y, j) => (j === i ? e.target.value : y)))} />
          {v.length > min && <button type="button" className="btn text" aria-label={`${label} ${i + 1} 지우기`} onClick={() => setV(v.filter((_, j) => j !== i))}>지우기</button>}
        </div>
      ))}
      {suggestions?.length ? <datalist id={lid}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist> : null}
      {v.length < max && <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => setV([...v, ""])}>{addLabel}</button>}
    </div>
  );
}
