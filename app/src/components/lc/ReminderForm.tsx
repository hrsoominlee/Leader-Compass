"use client";
import { useState } from "react";
import { AForm, Submit } from "./AForm";
import { saveRemindersAction } from "@/app/me/grow-actions";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
function Switch({ name, label, sub, on, set }: { name: string; label: string; sub: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="setrow">
      <div><div className="t16 strong" id={`${name}-l`}>{label}</div><div className="t14 sub">{sub}</div></div>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={`${name}-l`} className={`sw${on ? " on" : ""}`} onClick={() => set(!on)} />
      {on && <input type="hidden" name={name} value="1" />}
    </div>
  );
}
export function ReminderForm({ init }: { init: { cueOn: boolean; dayEndOn: boolean; dayEndTime: string } }) {
  const [cue, setCue] = useState(init.cueOn), [end, setEnd] = useState(init.dayEndOn), [t, setT] = useState(init.dayEndTime);
  return (
    <AForm action={saveRemindersAction} className="form" after={() => {}}>
      <Switch name="cueOn" label="상황 시간 알림" sub="정한 상황 시간에 새 행동을 한 줄로 떠올려 드려요." on={cue} set={setCue} />
      <Switch name="dayEndOn" label="하루 끝 알림" sub="그날 기록이 없을 때만 한 번 알려 드려요." on={end} set={setEnd} />
      {end && (
        <div className="field"><label htmlFor="det">하루 끝 알림 시각</label>
          <select id="det" name="dayEndTime" className="inp" value={t} onChange={(e) => setT(e.target.value)}>{TIMES.map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
      )}
      <Submit>저장하기</Submit>
    </AForm>
  );
}
