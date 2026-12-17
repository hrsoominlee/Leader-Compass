import Link from "next/link";
import { Top, initialOf } from "@/components/lc/Top";
import { DiagSection, Notables } from "@/components/lc/DiagScores";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { leaderProfile } from "@/lib/profile";
import { confirmedDiags, synthesis } from "@/lib/diagnostics";
import { leaderDiagnostics } from "@/lib/diag-scores";
import { withAi } from "@/lib/ai-limits";

// 내 진단: HR이 확인한 진단만. 구조화 진단은 척도 점수 시각화(시안 leader-diagnostics), 이전 방식 진단은 요약만.
export default async function MyProfile() {
  const u = await requireLeader();
  const [ds, sd, pending, org] = await Promise.all([
    confirmedDiags(u.id),
    leaderDiagnostics(u.orgId, u.id),
    db.diagnostic.count({ where: { orgId: u.orgId, leaderId: u.id, status: { not: "CONFIRMED" } } }),
    db.organization.findUnique({ where: { id: u.orgId }, select: { minRaters: true } }),
  ]);
  if (!sd.length) {
    return (
      <>
        <Top title="내 진단" initial={initialOf(u.name)} />
        <main>
          <section style={{ paddingTop: "var(--s-48)", display: "grid", gap: "var(--s-16)", justifyItems: "start" }}>
            <h1 className="t22">{pending > 0 ? `HR이 결과지 ${pending}건을 확인하고 있어요` : "아직 HR이 확인한 진단이 없어요"}</h1>
            <p className="t16 sub">확인이 끝나면 척도별 점수가 여기에 보여요.</p>
            <Link className="btn primary lg block" href="/me/coach" style={{ marginTop: "var(--s-16)" }}>기다리는 동안 AI 코치에게 묻기</Link>
          </section>
        </main>
      </>
    );
  }
  const [syn, p] = await Promise.all([withAi({ orgId: u.orgId, userId: u.id, kind: "synthesis" }, () => synthesis(u, ds)), leaderProfile(u.id)]);
  const has360 = sd.some((d) => d.instrument === "inhouse_360");
  const hasNotes = sd.some((d) => d.signals.length > 0);
  const jump = hasNotes ? [{ id: "notes", label: "주목 항목" }] : [];
  for (const d of sd) jump.push({ id: `dg-${d.id}`, label: d.name });
  return (
    <>
      <Top title="내 진단" initial={initialOf(u.name)} />
      <p className="t14 sub" style={{ padding: "0 var(--leader-pad) var(--s-16)" }}>진단 {sd.length}개 · 모두 HR이 확인했어요</p>
      {jump.length > 2 && <nav className="jump" aria-label="진단 이동">{jump.map((j) => <a key={j.id} href={`#${j.id}`}>{j.label}</a>)}</nav>}
      <main>
        <h1 className="sr">내 진단</h1>
        <Notables ds={sd} />
        {sd.length > 1 && (
          <div className="dx-synth">
            <span className="t12 sub">진단을 함께 보면</span>
            {syn ? <p className="t16" style={{ whiteSpace: "pre-wrap" }}>{syn}</p> : <p className="t14 sub">AI 코치가 연결되면 진단 사이를 잇는 해석이 여기에 나옵니다.</p>}
          </div>
        )}
        {sd.map((d) => <DiagSection key={d.id} d={d} minRaters={org?.minRaters ?? 3} />)}
        {!has360 && !p.empty && (
          <section className="dx-sec" aria-labelledby="sv-t">
            <div className="dx-head"><h2 id="sv-t" className="t18">설문 점수</h2><p className="t12 sub">5점 평균 · 본인과 팀원 평균</p></div>
            <div className="dx-rows">
              {p.items.filter((x) => x.others != null).map((x) => (
                <div className="dx-r" key={x.dim}>
                  <div className="name"><span className="t16 strong">{x.label}</span><span className="t12 sub num">{x.self != null ? `본인 ${x.self.toFixed(1)} · ` : ""}팀원 {x.others!.toFixed(1)}</span></div>
                  <div className="val" />
                  <div className="ruler"><div className="track" />{[1, 2, 3, 4, 5].map((t) => <div key={t} className="tick" style={{ left: `${((t - 1) / 4) * 100}%` }} />)}
                    <div className="dot compare" style={{ left: `${((x.others! - 1) / 4) * 100}%` }} />{x.self != null && <div className="dot hollow" style={{ left: `${((x.self - 1) / 4) * 100}%` }} />}</div>
                </div>
              ))}
            </div>
          </section>
        )}
        {p.comments.length > 0 && (
          <section className="dx-sec" aria-labelledby="cm-t">
            <div className="dx-head"><h2 id="cm-t" className="t18">팀원 코멘트</h2><p className="t12 sub">익명 · 나에게만 보여요</p></div>
            <ul className="dx-list t14">{p.comments.map((c, i) => <li key={i}>{c}</li>)}</ul>
          </section>
        )}
        <div className="dx-foot">
          <p className="t12 sub">진단 점수는 내 성장을 돕는 데만 쓰고, 평가·인사 결정에 쓰지 않아요.</p>
          <Link className="t14 link" href="/me">결과지 내용이 다르면 HR에 묻기</Link>
        </div>
      </main>
    </>
  );
}
