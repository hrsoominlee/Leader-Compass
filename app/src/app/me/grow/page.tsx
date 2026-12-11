import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { loadGrow } from "@/lib/grow-screen";
import { candidatesFor } from "@/lib/grow-candidates";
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
    const [{ cands, hasEvidence }, past] = await Promise.all([candidatesFor(u.id, u.orgId), G.pastPlans(who)]);
    return (
      <>
        <Top title="성장 계획" initial={initialOf(u.name)} />
        <main>
          <h1 className="t22" style={{ marginTop: "var(--s-8)" }}>바꿀 행동 하나를 골라 보세요</h1>
          <p className="t14 sub" style={{ marginTop: "var(--s-8)" }}>{hasEvidence ? "내 개발 영역 순서로 골랐어요." : "진단이 확인되면 내 개발 영역에 맞춰 순서가 바뀝니다."}</p>
          <div style={{ marginTop: "var(--s-16)" }}>
            {cands.map((c, i) => (
              <div key={c.id} className={`cand${i === 0 ? " first" : ""}`}>
                <div className="row-between"><span className="t12 sub">예전 행동</span>{i === 0 && hasEvidence && <span className="badge ink">추천</span>}</div>
                <p className="t14 sub" style={{ marginTop: "calc(-1 * var(--s-4))" }}>{c.old}</p>
                <h2 className="t18">{c.nw}</h2>
                {c.basis && <p className="t12 sub">근거: {c.basis}</p>}
                <Link className="btn lg" href={`/me/grow/goal?c=${c.id}`} style={{ justifySelf: "start" }}>이 행동으로 시작</Link>
              </div>
            ))}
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
