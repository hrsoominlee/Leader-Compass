import { redirect } from "next/navigation";
import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import * as G from "@/lib/growth";
import { Top } from "@/components/lc/Top";
import { RestartForm } from "@/components/lc/RestartForm";

export default async function RestartPage({ searchParams }: { searchParams: Promise<{ check?: string }> }) {
  const u = await requireLeader(); const sp = await searchParams;
  const c = sp.check ? await db.habitCheck.findFirst({ where: { id: sp.check, orgId: u.orgId, leaderId: u.id, answer: "SHAKY", restartId: null }, include: { habit: true } }) : null;
  if (!c) redirect("/me");
  const busy = await db.habit.findFirst({ where: { orgId: u.orgId, leaderId: u.id, active: true }, select: { id: true } });
  const o = c.habit;
  const sup = await db.supporter.findFirst({ where: { habitId: o.id, orgId: u.orgId, leaderId: u.id }, select: { name: true, role: true } });
  const contract = await G.restartPreview({ id: u.id, orgId: u.orgId, name: u.name }, c.id);
  return (
    <>
      <Top back="/me" title="같은 계획으로 다시 시작" />
      <main>
        <p className="t14 sub">지난 계획을 그대로 가져와 바로 실행부터 해요. 관찰은 다시 하지 않아요.</p>
        <dl className="dlist t14" style={{ marginTop: "var(--s-16)" }}>
          <div><dt>상황</dt><dd>{o.situation}</dd></div>
          <div><dt>새 행동</dt><dd>{o.newB}</dd></div>
          <div><dt>예전 행동</dt><dd>{o.oldB}</dd></div>
          <div><dt>기록 기준</dt><dd>{o.metric}</dd></div>
          <div><dt>지지자</dt><dd>{sup?.name ? `${sup.name}${sup.role ? ` (${sup.role})` : ""} · 메일은 꺼진 채로 가져와요` : "없음"}</dd></div>
        </dl>
        {contract && (
          <article className="contract" aria-labelledby="rc" style={{ marginTop: "var(--s-16)" }}>
            <h2 id="rc" className="t18">나와의 계약</h2>
            {contract.split("\n").map((l, i) => <p key={i} className="t14">{l}</p>)}
            <p className="t12 sub">시작하면 오늘 날짜로 다시 쓴 같은 계약이 저장돼요.</p>
          </article>
        )}
        {busy ? (
          <div className="note t14" style={{ marginTop: "var(--s-24)" }}><i className="ic s20 i-alert" /><div>지금 하는 계획을 마친 뒤 다시 시작할 수 있어요. <Link className="link" href="/me/grow">성장 계획으로</Link></div></div>
        ) : (
          <div style={{ marginTop: "var(--s-24)" }}>
            <RestartForm checkId={c.id} levels={[
              { lv: 1, name: "수준 1", sub: "가장 쉬운 상황에서만" },
              { lv: 2, name: "수준 2", sub: "조금 더 넓은 상황에서" },
              { lv: 3, name: "수준 3", sub: "모든 상황에서" },
            ]} />
          </div>
        )}
        <p className="t12 sub" style={{ marginTop: "var(--s-24)" }}>진단 데이터는 육성 전용이에요. 평가·인사 결정에 쓰지 않아요.</p>
      </main>
    </>
  );
}
