import { redirect } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import * as G from "@/lib/growth";
import { Top } from "@/components/lc/Top";
import { AbcForm } from "@/components/lc/AbcForm";
import { GrowNotes } from "@/components/lc/GrowFrame";

const WHEN: Record<string, string> = { am: "오전", pm: "오후", eve: "저녁" };
export default async function Scene({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const u = await requireLeader(); const sp = await searchParams;
  const who = { id: u.id, orgId: u.orgId, name: u.name };
  const pv = await G.planView(who);
  if (!pv || pv.legacy) redirect("/me/grow");
  const abc = await G.abcList(who);
  const after = sp.after === "miss" || sp.after === "old" ? sp.after : undefined;
  return (
    <>
      <Top back="/me/grow" title="장면 기록" />
      <main>
        <h1 className="t22" style={{ marginTop: "var(--s-8)" }}>{pv.plan.newB}</h1>
        <p className="t14 sub" style={{ marginTop: "var(--s-8)" }}>{after ? "어떤 장면이었는지 짚어 보면 다음 계획이 보여요. 나중에 적어도 기록은 이미 저장됐어요." : "장면이 끝난 직후에 적을수록 정확해요. 1분이면 돼요."}</p>
        <AbcForm habitId={pv.plan.id} chips={abc?.chips ?? { a: [], b: [], c: [] }} running={pv.plan.runDay != null} after={after} />
        <section className="block" aria-labelledby="lst">
          <h2 id="lst" className="t18">내 장면 기록 <span className="sub num t14" style={{ fontWeight: 400 }}>{abc?.rows.length ?? 0}건</span></h2>
          {abc && abc.rows.length > 0 ? (
            <div className="lv">
              {abc.rows.map((r, i) => (
                <div key={i} className="lv-row" style={{ gridTemplateColumns: "1fr", gap: "var(--s-4)" }}>
                  <span className="t12 sub num">{r.day}일째 · {WHEN[r.when]} · {r.kind === "OBS" ? "관찰" : "실행"}</span>
                  <span className="t14"><span className="strong">A</span> {r.a}</span><span className="t14"><span className="strong">B</span> {r.b}</span><span className="t14"><span className="strong">C</span> {r.c}</span>
                </div>
              ))}
            </div>
          ) : <p className="t14 sub">아직 적은 장면이 없어요.</p>}
        </section>
        <GrowNotes />
      </main>
    </>
  );
}
