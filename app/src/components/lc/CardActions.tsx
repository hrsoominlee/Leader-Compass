"use client";
// S6 맨 위 제안 카드 세 가지(올리기 / 2주 못 미침 / 유지 단계 시작). 경고색 없이 잉크 왼쪽 선. 한 번에 하나만 놓인다.
import Link from "next/link";
import { AForm, Submit } from "./AForm";
import { GoalsSheet, type GoalRow } from "./GoalsEditor";
import { levelUpAction, lowerLevelAction, startMaintenanceAction, continueRunAction } from "@/app/me/grow-actions";

export function LevelUpCard({ habitId, shown, goalText, judged, next }: { habitId: string; shown: string; goalText: string; judged: number; next: { level: number; sits: string; goal: string } }) {
  return (
    <section className="prop" aria-labelledby="u">
      <h2 id="u" className="t18">지난주 목표를 채웠어요. 다음 수준으로 올릴까요?</h2>
      <p className="t14 num"><span className="data strong">{shown}</span> <span className="sub">· 목표 {goalText} · 판정 {judged}일</span></p>
      <div className="detail"><span className="t12 sub">올리면 오늘부터</span><span className="t16 strong">수준 {next.level} · {next.sits}</span><span className="t14 sub num">이번 주 목표 {next.goal}</span></div>
      <AForm actions={{ up: (f) => levelUpAction(true, f), stay: (f) => levelUpAction(false, f) }} action={(f) => levelUpAction(true, f)} className="acts">
        <input type="hidden" name="id" value={habitId} />
        <Submit className="btn primary lg" op="up">올리기</Submit><Submit className="btn lg" op="stay">이대로 한 주 더</Submit>
      </AForm>
    </section>
  );
}

export function BlockedCard({ habitId, weeks, level, lowerText, goals, rec, sits, mode }: {
  habitId: string; weeks: { w: number; shown: string; goal: string }[]; level: number; lowerText: string; goals: GoalRow[]; rec: GoalRow[]; sits: string[]; mode: string;
}) {
  const optStyle = { textAlign: "left", cursor: "pointer", font: "inherit" } as const;
  return (
    <section className="prop" aria-labelledby="b">
      <h2 id="b" className="t18">2주 동안 목표에 못 미쳤어요</h2>
      <p className="t14 sub">목표가 지금 상황보다 높거나, 계기·결과가 예전 행동 쪽에 있을 수 있어요. 하나를 골라 계획을 고쳐요.</p>
      <div className="detail t14 num">{weeks.map((x) => <div key={x.w} className="row-between"><span>{x.w}주차</span><span><span className="data strong">{x.shown}</span> <span className="sub">/ 목표 {x.goal}</span></span></div>)}</div>
      {level > 1 ? (
        <AForm action={lowerLevelAction}>
          <input type="hidden" name="id" value={habitId} />
          <button type="submit" className="opt" style={optStyle}><span className="t16 strong">한 수준 낮추기</span><span className="t14 sub">{lowerText}</span><i className="chev" /></button>
        </AForm>
      ) : (
        <GoalsSheet habitId={habitId} goals={goals} rec={rec} sits={sits} mode={mode} label="목표 낮추기" className="opt" trigger={<><span className="t16 strong">목표 낮추기</span><span className="t14 sub">{lowerText}</span><i className="chev" /></>} />
      )}
      <Link className="opt" href="/me/grow?step=4"><span className="t16 strong">계기(A)나 결과(C) 고치기</span><span className="t14 sub">계획에서 한 칸 이상 고쳐 저장해요</span><i className="chev" /></Link>
      <p className="t12 sub">고를 때까지 기록은 그대로 할 수 있어요.</p>
    </section>
  );
}

export function MaintCard({ habitId }: { habitId: string }) {
  return (
    <section className="prop" aria-labelledby="mt">
      <h2 id="mt" className="t18">2주 연속 목표를 채웠어요. 유지 단계(4주)를 시작할까요?</h2>
      <div className="detail"><span className="t14">유지 단계에는 보상이 2주에 한 번, 상황 직전 알림은 쉬고, 기록 알림은 월·수·금이에요.</span></div>
      <AForm actions={{ start: startMaintenanceAction, cont: continueRunAction }} action={startMaintenanceAction} className="acts">
        <input type="hidden" name="id" value={habitId} />
        <Submit className="btn primary lg" op="start">유지 단계 시작</Submit><Submit className="btn lg" op="cont">실행 계속</Submit>
      </AForm>
    </section>
  );
}
