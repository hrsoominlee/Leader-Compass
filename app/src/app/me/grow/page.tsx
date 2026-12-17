import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { loadGrow } from "@/lib/grow-screen";
import { Suspense } from "react";
import { suggestBehaviors } from "@/lib/grow-suggest";
import { RefreshSuggestions } from "@/components/lc/RefreshSuggestions";
import * as G from "@/lib/growth";
import * as S from "@/lib/supporter";
import { Top, initialOf } from "@/components/lc/Top";
import { GrowFrame, GrowNotes } from "@/components/lc/GrowFrame";
import { LegacyCard } from "@/components/lc/LegacyCard";
import { md } from "@/lib/grow-ui";
import { LockedStep, Step1, Step2, Step3, Step4, Step5, Step6, Step7, Step8 } from "./steps";

export default async function Grow({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const u = await requireLeader(); const sp = await searchParams;
  const who = { id: u.id, orgId: u.orgId, name: u.name };
  const g = await loadGrow(who);

  if (!g) {
    const past = await G.pastPlans(who);
    return (
      <>
        <Top title="성장 계획" initial={initialOf(u.name)} />
        <main>
          <h1 className="t22" style={{ marginTop: "var(--s-8)" }}>바꿀 행동 하나를 정해 보세요</h1>
          <p className="t14 sub" style={{ marginTop: "var(--s-8)" }}>HR이 확인한 내 진단 결과를 바탕으로 AI가 제안해요. 마음에 드는 것이 없으면 직접 써도 돼요.</p>
          <div style={{ marginTop: "var(--s-16)" }}>
            <Suspense fallback={<p className="t14 sub" role="status">진단 결과를 보고 제안을 만들고 있어요…</p>}>
              <Suggestions u={{ id: u.id, orgId: u.orgId }} />
            </Suspense>
            <Link className="list-row" href="/me/grow/goal"><span className="t16 strong">직접 쓰기</span><span className="t14 sub">내가 바꾸고 싶은 행동을 직접 적어요</span><i className="chev" /></Link>
          </div>
          {past.length > 0 && (
            <section className="block list" aria-label="지난 계획">
              <h2 className="t18" style={{ marginBottom: "var(--s-8)" }}>지난 계획</h2>
              {past.map((p) => (
                <div key={p.id} className="list-row" style={{ cursor: "default" }}>
                  <span className="t16 strong">{p.newB}</span>
                  <span className="t14 sub num">{md(p.startedAt.getTime())} ~ {p.endedAt ? md(p.endedAt.getTime()) : ""} · {p.endKind === "GOAL" ? "목표 도달로 마침" : p.endKind === "STOP" ? "여기서 마침" : "다른 행동으로 바꿈"}{p.nextCheck ? ` · 다음 확인 ${p.nextCheck}` : ""}</span>
                </div>
              ))}
            </section>
          )}
          <GrowNotes />
        </main>
      </>
    );
  }

  if (g.h.state === "LEGACY") {
    return (
      <>
        <Top title="성장 계획" initial={initialOf(u.name)} />
        <main><LegacyCard oldB={g.h.oldB} newB={g.h.newB} metric={g.h.metric} habitId={g.h.id} /><GrowNotes /></main>
      </>
    );
  }

  const st = g.v.steps!;
  const asked = Number(sp.step);
  const view = Number.isInteger(asked) && asked >= 1 && asked <= 8 ? asked : st.now;
  const locked = st.steps[view - 1] === "locked";
  const seen = u.growthSeenSteps;
  const needAbc = !locked && (view === 3 || view === 4);
  const [abc, sup] = await Promise.all([needAbc ? G.abcList(who) : null, view === 4 || view === 5 ? S.supporterView(who) : null]);
  const back = view === 1 || view === 4 || view === 5 ? "/me" : undefined;
  return (
    <GrowFrame g={g} view={view} seen={seen} name={u.name} back={back}>
      {locked ? <LockedStep g={g} view={view} />
        : view === 1 ? <Step1 g={g} />
        : view === 2 ? <Step2 g={g} />
        : view === 3 ? <Step3 g={g} abc={abc} />
        : view === 4 ? <Step4 g={g} abc={abc} sup={sup} />
        : view === 5 ? <Step5 g={g} name={u.name} sup={sup} />
        : view === 6 ? <Step6 g={g} />
        : view === 7 ? <Step7 g={g} />
        : <Step8 g={g} />}
    </GrowFrame>
  );
}

// AI 제안 목록. 처음 만들 때는 AI를 기다리므로 Suspense 안에서 따로 그린다.
async function Suggestions({ u }: { u: { id: string; orgId: string } }) {
  const r = await suggestBehaviors(u);
  if (r.status === "no_diag") return <p className="t14 sub">{r.hasDiag ? "확인된 진단에 개발 영역이 없어 제안할 행동이 없어요. 직접 써 주세요." : "아직 HR이 확인한 진단이 없어요. 진단이 확인되면 맞춤 제안이 보여요. 지금은 직접 써 주세요."}</p>;
  if (r.status !== "ok") return <p className="t14 sub" role="status">{r.message}</p>;
  return (
    <>
      {r.items.map((c, i) => (
        <div key={c.id} className={`cand${i === 0 ? " first" : ""}`}>
          <span className="t12 sub">지금 행동</span>
          <p className="t14 sub" style={{ marginTop: "calc(-1 * var(--s-4))" }}>{c.oldB}</p>
          <h2 className="t18">{c.newB}</h2>
          {c.basis && <p className="t12 sub">근거: {c.basis}</p>}
          <Link className="btn lg" href={`/me/grow/goal?s=${encodeURIComponent(c.id)}`} style={{ justifySelf: "start" }}>이 행동으로 시작</Link>
        </div>
      ))}
      <RefreshSuggestions />
    </>
  );
}
