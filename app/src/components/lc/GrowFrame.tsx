// 성장 계획 화면 공통 틀: 머리, 8칸 단계 표시, 과제 머리, 본문, 맨 아래 링크와 각주 두 줄.
import type { ReactNode } from "react";
import { Top, initialOf } from "./Top";
import { StepHead } from "./StepHead";
import { EndLinks } from "./EndLinks";
import type { GrowData } from "@/lib/grow-screen";
import * as R from "@/lib/growth-rules";
import { levelSits, STEP_NAMES } from "@/lib/grow-ui";

export const taskMeta = (g: GrowData) => {
  const { h, v, today } = g;
  const sc = v.observation?.scenes ?? 0;
  if (h.state === "OBSERVE") return `관찰 ${today}일째 · ${h.mode === "count" && sc > 5 ? `장면 ${sc}건` : `장면 ${sc}/5건`} · 상황: ${h.situation}`;
  if (h.state === "PLAN") return "관찰 끝 · 계획 세우는 중";
  if (h.state === "MAINTAIN" && h.maintDay != null) { const m = R.maintWeekNo(h.maintDay, today); return m === 0 ? "유지 시작 · 다음 주부터 1주째" : `유지 ${m}주째 / 4주`; }
  if (h.runDay != null) return `${today}일째 · ${v.week}주차 · 연습 수준 ${v.plan.level} · ${levelSits(h, v.plan.level)}`;
  return "";
};

export function GrowFooter({ g, started = g.h.runDay != null }: { g: GrowData; started?: boolean }) {
  return (
    <>
      <EndLinks habitId={g.h.id} started={started} day={g.today} logCount={g.h.logs.length} />
      <GrowNotes />
    </>
  );
}
export const GrowNotes = () => (
  <div className="foot"><p className="t12 sub">HR에는 과제 이름과 기록 여부만 보여요.</p><p className="t12 sub">Watson &amp; Tharp(2014)의 기법을 바탕으로 Leader Compass가 정한 기준입니다.</p></div>
);

export function GrowFrame({ g, view, seen, name, back, children, task = true, footer = true }: {
  g: GrowData; view: number; seen: number[]; name: string; back?: string; children: ReactNode; task?: boolean; footer?: boolean;
}) {
  const st = g.v.steps!;
  const locked = st.steps[view - 1] === "locked";
  return (
    <>
      <Top title={back ? STEP_NAMES[view - 1] : "성장 계획"} back={back} initial={back ? undefined : initialOf(name)} />
      <main>
        <StepHead view={view} now={st.now} states={st.steps} autoOpen={!locked && !seen.includes(view)} />
        {task && <div className="task"><h1 className="t22">{g.h.newB}</h1><p className="t14 sub num">{taskMeta(g)}</p></div>}
        {children}
        {footer && <GrowFooter g={g} />}
      </main>
    </>
  );
}
