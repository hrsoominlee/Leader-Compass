"use client";
// 수준별 주간 목표 표(S4, S6 "목표 고치기"). 값 옆에 늘 "추천 {값}"을 두고, 줄을 누르면 펼쳐 종류(%/번)와 값을 고친다. 하한 없음.
import { useState } from "react";
import { Sheet } from "./Sheet";
import { AForm, Submit } from "./AForm";
import { editGoalsAction } from "@/app/me/grow-actions";

export type GoalRow = { kind: string; value: number };
const short = (g: GoalRow) => (g.kind === "pct" ? `${g.value}%` : `${g.value}번`);
const maxCount = (mode: string) => (mode === "count" ? 99 : 7);

export function GoalsEditor({ goals, rec, sits, mode, name = "goals" }: { goals: GoalRow[]; rec: GoalRow[]; sits: string[]; mode: string; name?: string }) {
  const [v, setV] = useState<GoalRow[]>(goals);
  const [open, setOpen] = useState<number | null>(null);
  const upd = (i: number, g: GoalRow) => setV(v.map((x, j) => (j === i ? g : x)));
  return (
    <div className="lv" aria-label="연습 수준과 주간 목표">
      <input type="hidden" name={name} value={JSON.stringify(v)} />
      {v.map((g, i) => {
        const r = rec[i], same = g.kind === r.kind && g.value === r.value, edit = open === i;
        const step = g.kind === "pct" ? 5 : 1, lo = g.kind === "pct" ? 5 : 1, hi = g.kind === "pct" ? 100 : maxCount(mode);
        return (
          <div key={i} className={`lv-row${edit ? " edit" : ""}`}>
            <button type="button" aria-expanded={edit} aria-label={`수준 ${i + 1} 목표 ${short(g)} 고치기`} onClick={() => setOpen(edit ? null : i)}
              style={{ gridColumn: "1 / span 3", display: "grid", gridTemplateColumns: "56px 1fr auto", gap: "var(--s-4) var(--s-12)", alignItems: "center", background: "none", border: 0, padding: 0, font: "inherit", textAlign: "left", cursor: "pointer", color: "inherit", minHeight: "var(--touch)" }}>
              <span className="t14 lvn">수준 {i + 1}</span><span className="t14">{sits[i]}</span><span className="val" style={{ color: !same ? "var(--b-700)" : undefined }}>{short(g)}</span>
              <span className="rec-v t12 sub" style={{ gridColumn: "2 / span 2", display: "flex", justifyContent: "space-between" }}>
                <span>{edit ? "고치는 중" : same ? (g.kind === "pct" ? "주간 성공률 이상" : "한 주에 했어요 이상") : "내가 정함"}</span>
                <span className="num">추천 {short(r)}</span>
              </span>
            </button>
            {edit && (
              <div className="editbox">
                <div className="seg full t14" role="radiogroup" aria-label="목표 종류">
                  {[["pct", "주간 성공률 %"], ["count", "했어요 횟수"]].map(([k, l]) => (
                    <span key={k} role="radio" aria-checked={g.kind === k} tabIndex={0} className={g.kind === k ? "on" : ""} style={{ cursor: "pointer" }}
                      onClick={() => g.kind !== k && upd(i, k === "pct" ? { kind: "pct", value: r.kind === "pct" ? r.value : 50 } : { kind: "count", value: Math.min(r.kind === "count" ? r.value : 3, maxCount(mode)) })}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), g.kind !== k && upd(i, k === "pct" ? { kind: "pct", value: 50 } : { kind: "count", value: 3 }))}>{l}</span>
                  ))}
                </div>
                <div className="stepper">
                  <button type="button" aria-label={`${step}${g.kind === "pct" ? "%" : "번"} 낮추기`} disabled={g.value - step < lo} onClick={() => upd(i, { ...g, value: g.value - step })}>−</button>
                  <span className="v" role="status" aria-label={`수준 ${i + 1} 목표`}>{short(g)}</span>
                  <button type="button" aria-label={`${step}${g.kind === "pct" ? "%" : "번"} 올리기`} disabled={g.value + step > hi} onClick={() => upd(i, { ...g, value: g.value + step })}>+</button>
                </div>
                <p className="t12 sub">{g.kind === "pct" ? "5% 단위로 고쳐요. 낮게 시작해도 괜찮아요." : `한 주에 ${lo}~${hi}번 안에서 고쳐요. 낮게 시작해도 괜찮아요.`}</p>
                {!same && <button type="button" className="btn text" style={{ justifySelf: "start" }} onClick={() => upd(i, { ...r })}>추천값으로 ({short(r)})</button>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// 6단계 "목표 고치기" / 막힘 카드 "목표 낮추기": 같은 표를 시트로 연다.
export function GoalsSheet({ habitId, goals, rec, sits, mode, trigger, className = "link", defaultOpen = false, label = "목표 고치기" }: {
  habitId: string; goals: GoalRow[]; rec: GoalRow[]; sits: string[]; mode: string; trigger: React.ReactNode; className?: string; defaultOpen?: boolean; label?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <button type="button" className={className} style={className === "link" ? { background: "none", border: 0, font: "inherit", cursor: "pointer", minHeight: 44 } : undefined} onClick={() => setOpen(true)}>{trigger}</button>
      <Sheet open={open} onClose={() => setOpen(false)} label={label}>
        <span className="grab" />
        <h2 className="t22">{label}</h2>
        <AForm action={editGoalsAction} after={() => setOpen(false)} className="form" style={{ marginTop: 0 }}>
          <input type="hidden" name="id" value={habitId} />
          <GoalsEditor goals={goals} rec={rec} sits={sits} mode={mode} />
          <p className="t14 sub">저장하면 이번 주 판정부터 적용돼요.</p>
          <Submit>목표 저장</Submit>
          <button type="button" className="btn lg wide" onClick={() => setOpen(false)}>닫기</button>
        </AForm>
      </Sheet>
    </>
  );
}
