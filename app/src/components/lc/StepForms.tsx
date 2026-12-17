"use client";
// 7단계 재발 대비, 8단계 유지 계획·마치기 버튼.
import { useState } from "react";
import { HelpLabel } from "./FieldHelp";
import { Sheet } from "./Sheet";
import { AForm, Submit } from "./AForm";
import { saveRelapseAction, saveMaintPlanAction, startMaintenanceAction, continueRunAction, returnToRunAction, finishAction } from "@/app/me/grow-actions";

type Pair = { situation: string; action: string };
export function RelapseForm({ habitId, init, afterMiss }: { habitId: string; init: Pair[]; afterMiss: string }) {
  const [v, setV] = useState<Pair[]>(init.length ? init : [{ situation: "", action: "" }]);
  const set = (i: number, k: keyof Pair, x: string) => setV(v.map((p, j) => (j === i ? { ...p, [k]: x } : p)));
  return (
    <AForm action={saveRelapseAction} className="form" style={{ marginTop: "var(--s-24)" }}>
      <input type="hidden" name="id" value={habitId} /><input type="hidden" name="pairs" value={JSON.stringify(v)} />
      <div className="field"><HelpLabel k="relapse" as="span" name="무너지기 쉬운 상황과 그때 할 행동" className="lb">무너지기 쉬운 상황과 그때 할 행동 <span className="req">1쌍 이상</span></HelpLabel>
        {v.map((p, i) => (
          <div key={i} className="sup" style={{ gap: "var(--s-8)" }}>
            <input className="inp" aria-label={`상황 ${i + 1}`} value={p.situation} maxLength={200} onChange={(e) => set(i, "situation", e.target.value)} />
            <input className="inp" aria-label={`그때 할 행동 ${i + 1}`} value={p.action} maxLength={200} onChange={(e) => set(i, "action", e.target.value)} />
            {v.length > 1 && <button type="button" className="btn text" style={{ justifySelf: "start" }} onClick={() => setV(v.filter((_, j) => j !== i))}>지우기</button>}
          </div>
        ))}
        {v.length < 10 && <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => setV([...v, { situation: "", action: "" }])}>상황 추가</button>}
      </div>
      <div className="field"><HelpLabel k="afterMiss" name="한 번 놓친 다음 날 할 일" htmlFor="afterMiss">한 번 놓친 다음 날 할 일 <span className="opt-l">선택</span></HelpLabel><input id="afterMiss" className="inp" name="afterMiss" defaultValue={afterMiss} maxLength={200} /></div>
      <Submit>저장</Submit>
    </AForm>
  );
}

export function MaintPlanForm({ habitId, cues, dropCues, naturalResult }: { habitId: string; cues: string[]; dropCues: string[]; naturalResult: string }) {
  return (
    <AForm action={saveMaintPlanAction} className="form" style={{ marginTop: "var(--s-16)" }}>
      <input type="hidden" name="id" value={habitId} />
      {cues.length > 0 && (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <HelpLabel k="dropCues" as="legend" name="걷어낼 단서" className="lb"><span style={{ fontSize: "var(--t-14)", fontWeight: "var(--w-strong)" }}>걷어낼 단서 <span className="opt-l">선택</span></span></HelpLabel>
          {cues.map((c) => <label key={c} className="check t14" style={{ paddingTop: 0 }}><input type="checkbox" name="dropCues" value={c} defaultChecked={dropCues.includes(c)} /><span className="bx" /><span>{c}</span></label>)}
        </fieldset>
      )}
      <div className="field"><HelpLabel k="naturalResult" name="팀 안에서 자연스럽게 따라오는 결과" htmlFor="nat">팀 안에서 자연스럽게 따라오는 결과 <span className="opt-l">선택</span></HelpLabel><input id="nat" className="inp" name="naturalResult" defaultValue={naturalResult} maxLength={200} /></div>
      <Submit className="btn lg wide">유지 계획 저장</Submit>
    </AForm>
  );
}

export function MaintActions({ habitId, kind, met, judged }: { habitId: string; kind: "start" | "reached" | "retry"; met?: number; judged?: number }) {
  const [sheet, setSheet] = useState<null | "goal" | "stop">(null);
  const close = () => setSheet(null);
  const idf = <input type="hidden" name="id" value={habitId} />;
  return (
    <div style={{ display: "grid", gap: "var(--s-8)", marginTop: "var(--s-16)" }}>
      {kind === "start" && (
        <AForm actions={{ start: startMaintenanceAction, cont: continueRunAction }} action={startMaintenanceAction} style={{ display: "grid", gap: "var(--s-8)" }}>{idf}<Submit op="start">유지 단계 시작</Submit><Submit className="btn lg wide" op="cont">실행 계속</Submit></AForm>
      )}
      {kind === "reached" && <><p className="t16 strong">유지 4주 중 {met}주 목표를 채웠어요.</p><button type="button" className="btn primary lg wide" onClick={() => setSheet("goal")}>목표 도달로 마치기</button><button type="button" className="btn text" onClick={() => setSheet("stop")}>여기서 마치기</button></>}
      {kind === "retry" && (
        <>
          <p className="t16">유지 4주 중 {met}주 목표를 채웠어요. 실행으로 돌아가 한 번 더 다질 수 있어요.</p>
          <AForm action={returnToRunAction}>{idf}<Submit>실행으로 돌아가기</Submit></AForm>
          <button type="button" className="btn lg wide" onClick={() => setSheet("stop")}>여기서 마치기</button>
        </>
      )}
      <Sheet open={sheet === "goal"} onClose={close} label="목표 도달로 마치기">
        <span className="grab" /><h2 className="t22">목표 도달로 마칠까요?</h2><p className="t16">기록은 그대로 남아요. 4주 뒤에 한 번 안부를 여쭤볼게요.</p>
        <AForm action={(f) => finishAction("GOAL", f)} redirect="/me/grow">{idf}<Submit>목표 도달로 마치기</Submit><button type="button" className="btn lg wide" style={{ marginTop: "var(--s-8)" }} onClick={close}>계속하기</button></AForm>
      </Sheet>
      <Sheet open={sheet === "stop"} onClose={close} label="여기서 마치기">
        <span className="grab" /><h2 className="t22">여기서 마칠까요?</h2><p className="t16">이번 계획의 기록은 그대로 남아요. 같은 행동이나 다른 행동을 언제든 다시 고를 수 있어요.</p>
        <AForm action={(f) => finishAction("STOP", f)} redirect="/me/grow">{idf}<Submit>여기서 마치기</Submit><button type="button" className="btn lg wide" style={{ marginTop: "var(--s-8)" }} onClick={close}>계속하기</button></AForm>
      </Sheet>
    </div>
  );
}
