"use client";
// S4 계획 세우기: A 계기 바꾸기 · B 행동 바꾸기 · B 연습 수준과 주간 목표 · C 보상 메뉴와 칭찬 한 줄 · C 지지자(다른 화면으로).
import { useState } from "react";
import Link from "next/link";
import { HelpLabel } from "./FieldHelp";
import type { GrowHelpKey } from "@/lib/grow-help";
import { AForm, FieldErr, Submit } from "./AForm";
import { ListField } from "./ListField";
import { GoalsEditor, type GoalRow } from "./GoalsEditor";
import { RewardEditor, type RewardRow } from "./RewardEditor";
import { savePlanAction } from "@/app/me/grow-actions";

export type PlanInit = {
  habitId: string; newB: string; started: boolean; mode: string; baseline: number | null; scenesN: number; high: boolean; startLevel: number;
  cues: string[]; selfTalk: string; incompatible: boolean; breakAction: string; rehearsal: string; level1Sits: string[]; level2Sits: string[];
  goals: GoalRow[]; rec: GoalRow[]; rewardMenu: RewardRow[]; selfPraise: string; favorite: string; teamResult: string;
  aOpts: string[]; supporterText: string;
};

const Head = ({ k, t, sub, h }: { k: string; t: string; sub?: string; h: GrowHelpKey }) => (
  <section className="sect"><HelpLabel k={h} as="h2" name={t} className="t18"><span className="ab">{k}</span>{t}</HelpLabel>{sub && <p className="t14 sub">{sub}</p>}</section>
);

export function PlanForm({ p }: { p: PlanInit }) {
  const [praise, setPraise] = useState(p.selfPraise);
  const [lv3, setLv3] = useState(p.startLevel === 3);
  const sits = [p.level1Sits.filter(Boolean).join(", ") || "수준 1 상황", [...p.level1Sits, ...p.level2Sits].filter(Boolean).join(", ") || "수준 1 + 더할 상황", "모든 상황"];
  return (
    <AForm action={savePlanAction} redirect={p.started ? "/me/grow?step=6" : "/me/grow?step=5"} className="form" style={{ marginTop: 0 }}>
      <input type="hidden" name="id" value={p.habitId} /><input type="hidden" name="startLevel" value={lv3 ? 3 : 1} />
      <Head h="secA" k="A" t="계기 바꾸기" sub="새 행동이 떠오르게 단서와 환경을 먼저 바꿔요." />
      <div className="field"><HelpLabel k="cues" as="span" name="새 행동이 떠오르게 할 단서" className="lb">새 행동이 떠오르게 할 단서 <span className="req">1개 이상</span></HelpLabel>
        <ListField name="cues" init={p.cues} label="단서" addLabel="단서 추가" /><FieldErr name="cues" /></div>
      <div className="field"><HelpLabel k="selfTalk" name="그 순간 나에게 할 말" htmlFor="selfTalk">그 순간 나에게 할 말 <span className="opt-l">선택</span></HelpLabel>
        <input id="selfTalk" className="inp" name="selfTalk" defaultValue={p.selfTalk} maxLength={200} /></div>

      <Head h="secB" k="B" t="행동 바꾸기" />
      <div className="field"><span className="lb">새 행동</span><p className="t16">{p.newB}</p></div>
      <label className="check t14" style={{ paddingTop: 0 }}><input type="checkbox" name="incompatible" value="1" defaultChecked={p.incompatible} /><span className="bx"><i className="ic s16 i-check" style={{ visibility: "hidden" }} /></span><span>새 행동을 하는 동안 예전 행동을 함께 할 수 없어요 <span className="req" style={{ color: "var(--b-700)", fontSize: "var(--t-12)" }}>필수</span></span></label>
      <FieldErr name="incompatible" />
      <div className="field"><HelpLabel k="planBreak" name="끊을 고리에서 할 행동" htmlFor="breakAction">끊을 고리에서 할 행동 <span className="req">필수</span></HelpLabel>
        <input id="breakAction" className="inp" name="breakAction" defaultValue={p.breakAction} maxLength={200} /><FieldErr name="breakAction" /></div>
      <div className="field"><HelpLabel k="rehearsal" name="머릿속 연습" htmlFor="rehearsal">머릿속 연습 <span className="opt-l">선택 · 언제, 어떻게</span></HelpLabel>
        <input id="rehearsal" className="inp" name="rehearsal" defaultValue={p.rehearsal} maxLength={200} /></div>

      <Head h="secLevel" k="B" t="연습 수준과 주간 목표" sub="앱이 추천한 값이에요. 내 상황에 맞게 고쳐 주세요." />
      <div className="field"><HelpLabel k="level1" as="span" name="수준 1 상황" className="lb">수준 1 상황 <span className="req">1개 이상</span></HelpLabel>
        <ListField name="level1Sits" init={p.level1Sits} label="수준 1 상황" placeholder="가장 쉬운 상황" suggestions={p.aOpts} addLabel="상황 추가" max={4} /><FieldErr name="level1Sits" /></div>
      <div className="field"><HelpLabel k="level2" as="span" name="수준 2에 더할 상황" className="lb">수준 2에 더할 상황 <span className="opt-l">선택</span></HelpLabel>
        <ListField name="level2Sits" init={p.level2Sits} min={0} label="수준 2 상황" placeholder="수준 1에 더할 상황" suggestions={p.aOpts} addLabel="상황 더하기" max={4} /></div>
      <div className="figs"><div><span className={`t28 big num ${p.baseline != null ? "data" : "sub"}`}>{p.baseline ?? "–"}</span>{p.baseline != null && <span className="unit">%</span>}
        <div className="t12 sub">{p.baseline != null ? `관찰 때 새 행동 비율 · 장면 ${p.scenesN}건` : "기준선 없음 · 관찰 기간에 그 상황이 기록되지 않았어요"}</div></div></div>
      {p.high && (
        <div className="note info t14" role="status"><i className="ic s20 i-alert" /><div>관찰 기간에 이미 {p.baseline}% 하고 계셨어요. 기록만 해도 좋아질 수 있어요.
          <div style={{ display: "grid", gap: "var(--s-8)", marginTop: "var(--s-8)" }}>
            <Link className="btn" href="/me/grow/goal">목표를 더 어려운 상황으로(1단계로)</Link>
            <label className="check t14" style={{ paddingTop: 0 }}><input type="checkbox" checked={lv3} onChange={(e) => setLv3(e.target.checked)} /><span className="bx"><i className="ic s16 i-check" style={{ visibility: "hidden" }} /></span><span>수준 3부터 시작</span></label></div></div></div>
      )}
      <div><GoalsEditor goals={p.goals} rec={p.rec} sits={sits} mode={p.mode} /><FieldErr name="goals" />
        <p className="t14 sub" style={{ marginTop: "var(--s-16)" }}>시작하면 수준 1부터 해요. 목표는 실행 중에도 고칠 수 있어요.</p>
        <details className="fold"><summary className="t14 link">추천은 어떻게 정하나요?</summary>
          <p className="t14 sub">관찰 때 새 행동이 나온 비율(기준선)보다 조금 높게 잡아요. 수준 1은 기준선 + 10%, 수준 3은 70%, 수준 2는 그 가운데예요. 기준선이 없으면 수준 1은 한 주에 1번부터 시작해요. 예: 기준선 20% → 30% · 50% · 70%.</p></details></div>

      <Head h="rewards" k="C" t="보상 메뉴" sub="주간 목표를 채운 주에 점수로 나에게 줘요. 했어요 1번 = 1점." />
      <div><RewardEditor init={p.rewardMenu} /><FieldErr name="rewardMenu" /></div>
      <div className="field">
        <HelpLabel k="selfPraise" name="했어요를 누를 때 나에게 할 말" htmlFor="selfPraise">했어요를 누를 때 나에게 할 말 <span className="opt-l">선택 · 40자까지</span></HelpLabel>
        <div style={{ position: "relative" }}>
          <input id="selfPraise" className="inp" name="selfPraise" value={praise} maxLength={40} onChange={(e) => setPraise(e.target.value)} style={{ paddingRight: 64 }} />
          <span className="t12 sub num" style={{ position: "absolute", right: "var(--s-12)", top: 0, height: "var(--touch)", display: "flex", alignItems: "center" }}>{[...praise].length}/40</span></div>
        <FieldErr name="selfPraise" />
        <div className="toast-pv" aria-label="토스트 미리 보기"><span className="t16 strong">{praise ? `"${praise.replace(/^"|"$/g, "")}"` : "기록했어요"}</span><span className="t14 pv">+1점</span></div>
        <p className="t12 sub">비워 두면 &quot;기록했어요&quot;만 보여요.</p>
      </div>
      <div className="field"><HelpLabel k="favorite" name="새 행동 뒤에 둘 좋아하는 일" htmlFor="favorite">새 행동 뒤에 둘 좋아하는 일 <span className="opt-l">선택</span></HelpLabel><input id="favorite" className="inp" name="favorite" defaultValue={p.favorite} maxLength={200} /></div>
      <div className="field"><HelpLabel k="teamResult" name="팀 안에서 새 행동 뒤에 따라올 결과" htmlFor="teamResult">팀 안에서 새 행동 뒤에 따라올 결과 <span className="opt-l">선택</span></HelpLabel><input id="teamResult" className="inp" name="teamResult" defaultValue={p.teamResult} maxLength={200} /></div>
      <Link className="list-row" href="/me/grow/supporter" style={{ borderTop: "var(--line)" }}><span className="t16 strong">지지자 <span className="sub" style={{ fontWeight: 400 }}>선택</span></span><span className="t14 sub">{p.supporterText}</span><i className="chev" /></Link>
      <div>
        <p className="t14 sub">보상과 칭찬은 나만 봐요. 회사와 지지자에게 가지 않아요.</p>
        <Submit style={{ marginTop: "var(--s-16)" }}>계획 저장</Submit>
      </div>
    </AForm>
  );
}
