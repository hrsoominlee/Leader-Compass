"use client";
// S1 목표 정하기(새로 만들기 / 시작 전 고치기). 기록 방식은 처음에만 고를 수 있고, 계획을 시작하면 바꿀 수 없다.
import { useState } from "react";
import { HelpLabel } from "./FieldHelp";
import { AForm, FieldErr, Submit } from "./AForm";
import { confirmGoalAction, editGoalAction } from "@/app/me/grow-actions";
import { DOW_KO, DOW_ORDER, vagueHintUi } from "@/lib/grow-ui";

type Cue = { dow: number; time: string };
export type GoalInit = { id?: string; situation: string; newB: string; oldB: string; metric: string; mode: string; cueTimes: Cue[]; origin?: string; basis?: string };

export function GoalForm({ init, edit }: { init: GoalInit; edit: boolean }) {
  const [newB, setNewB] = useState(init.newB);
  const [mode, setMode] = useState(init.mode);
  const [cues, setCues] = useState<Cue[]>(init.cueTimes);
  const [adding, setAdding] = useState(false);
  const [dow, setDow] = useState(1);
  const [time, setTime] = useState("10:00");
  return (
    <AForm action={edit ? editGoalAction : confirmGoalAction} redirect={edit ? "/me/grow?step=1" : "/me/grow?step=2"} className="form">
      {edit && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="cueTimes" value={JSON.stringify(cues)} />
      <input type="hidden" name="origin" value={init.origin ?? ""} /><input type="hidden" name="basis" value={init.basis ?? ""} />
      <div className="field"><HelpLabel k="situation" name="어떤 상황에서" htmlFor="situation">어떤 상황에서 <span className="req">필수</span></HelpLabel>
        <input id="situation" className="inp" name="situation" defaultValue={init.situation} maxLength={300} /><FieldErr name="situation" /></div>
      <div className="field"><HelpLabel k="newB" name="무엇을 할까요" htmlFor="newB">무엇을 할까요 <span className="req">필수</span></HelpLabel>
        <textarea id="newB" className="inp" name="newB" rows={2} value={newB} onChange={(e) => setNewB(e.target.value)} maxLength={300} /><FieldErr name="newB" />
        {vagueHintUi(newB) && <p className="t14 sub" role="status">어떤 말이나 동작으로 드러나나요?</p>}</div>
      <div className="field"><HelpLabel k="oldB" name="대신할 예전 행동" htmlFor="oldB">대신할 예전 행동 <span className="req">필수</span></HelpLabel>
        <input id="oldB" className="inp" name="oldB" defaultValue={init.oldB} maxLength={300} /><FieldErr name="oldB" /></div>
      <div className="field"><HelpLabel k="metric" name="기록 기준" htmlFor="metric">기록 기준 <span className="req">필수</span></HelpLabel>
        <input id="metric" className="inp" name="metric" defaultValue={init.metric} maxLength={300} /><FieldErr name="metric" /></div>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <HelpLabel k="mode" as="legend" name="이 상황은 얼마나 자주 오나요" className="lb" ><span style={{ fontSize: "var(--t-14)", lineHeight: "var(--lh-14)", fontWeight: "var(--w-strong)" }}>이 상황은 얼마나 자주 오나요? <span className="req">필수</span></span></HelpLabel>
        <p className="t14 sub">고른 답에 따라 기록 버튼이 달라져요.</p>
        <div className="choices" role="radiogroup" aria-label="기록 방식">
          {[["day", "하루 한 번 이하", "하루에 한 번, 했어요 · 못 했어요 · 상황 없었어요 중 하나를 눌러요"], ["count", "하루 여러 번", "상황이 올 때마다 +1로 세요"]].map(([v, t, s]) => (
            <label key={v} className="choice" style={edit ? { opacity: 0.8, cursor: "default" } : undefined}>
              <input type="radio" name="mode" value={v} checked={mode === v} disabled={edit} onChange={() => setMode(v)} /><span className="rd" /><span className="t16 strong">{t}</span><span className="t14 sub">{s}</span>
            </label>
          ))}
        </div>
        {edit && <input type="hidden" name="mode" value={mode} />}
        <FieldErr name="mode" />
        <p className="t12 sub" style={{ display: "flex", gap: "var(--s-4)", alignItems: "center" }}><i className="ic s16 i-lock" />{edit ? "바꾸려면 '다른 행동으로 바꾸기'로 새 계획을 시작해요." : "관찰을 시작하면 기록 방식은 바꿀 수 없어요."}</p>
      </fieldset>
      <div className="field"><HelpLabel k="cueTimes" as="span" name="상황 요일·시각" className="lb">상황 요일·시각 <span className="opt-l">선택 · 최대 3개</span></HelpLabel>
        {cues.map((c, i) => (
          <div className="slot t16" key={i}><span className="num">{DOW_KO[c.dow]} {c.time}</span><button type="button" className="btn text" aria-label={`${DOW_KO[c.dow]} ${c.time} 지우기`} onClick={() => setCues(cues.filter((_, j) => j !== i))}>지우기</button></div>
        ))}
        {!adding ? <><button type="button" className="btn lg wide" disabled={cues.length >= 3} onClick={() => setAdding(true)}>시각 추가</button>{cues.length >= 3 && <p className="t12 sub">3개까지 적을 수 있어요.</p>}</> : (
          <div className="lv-row edit" style={{ display: "grid", gridTemplateColumns: "1fr", margin: 0 }}>
            <div className="kind" style={{ gridTemplateColumns: "repeat(7,1fr)" }} role="radiogroup" aria-label="요일">
              {DOW_ORDER.map((d) => <button key={d} type="button" role="radio" aria-checked={dow === d} className={dow === d ? "on" : ""} onClick={() => setDow(d)}>{DOW_KO[d]}</button>)}
            </div>
            <input type="time" className="inp" aria-label="시각" value={time} onChange={(e) => setTime(e.target.value)} />
            <div className="rw-acts"><button type="button" className="btn" onClick={() => setAdding(false)}>취소</button><button type="button" className="btn primary" onClick={() => { if (/^\d{2}:\d{2}$/.test(time) && !cues.some((c) => c.dow === dow && c.time === time)) setCues([...cues, { dow, time }]); setAdding(false); }}>추가</button></div>
          </div>
        )}
        <p className="t14 sub">관찰이 끝난 뒤부터 그 시각 10분 전에 오늘 할 행동을 알려 드려요.</p>
      </div>
      <div>
        <Submit>{edit ? "저장" : "목표 확정하고 관찰 시작"}</Submit>
        {!edit && <p className="t14 sub" style={{ marginTop: "var(--s-12)" }}>확정하면 오늘이 1일째예요. 처음에는 바꾸려 하지 않고 지켜보기만 해요.</p>}
      </div>
    </AForm>
  );
}
