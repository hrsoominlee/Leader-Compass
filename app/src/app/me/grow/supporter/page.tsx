import { redirect } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadGrow } from "@/lib/grow-screen";
import * as S from "@/lib/supporter";
import { Top } from "@/components/lc/Top";
import { StepHead } from "@/components/lc/StepHead";
import { GrowNotes } from "@/components/lc/GrowFrame";
import { SupporterInput, ConsentForm, SupporterStatusActions } from "@/components/lc/SupporterForms";

export default async function SupporterPage({ searchParams }: { searchParams: Promise<{ view?: string; edit?: string }> }) {
  const u = await requireLeader(); const sp = await searchParams;
  const who = { id: u.id, orgId: u.orgId, name: u.name };
  const g = await loadGrow(who);
  if (!g || g.h.state === "LEGACY") redirect("/me/grow");
  const row = await db.supporter.findFirst({ where: { habitId: g.h.id, orgId: u.orgId, leaderId: u.id }, select: { name: true, role: true, email: true } });
  const sup = await S.supporterView(who, g.h.id);
  const st = g.v.steps!;
  const myDomain = u.email.split("@")[1]?.toLowerCase() ?? "";
  const head = <StepHead view={4} now={st.now} states={st.steps} autoOpen={false} />;
  if (sp.view === "consent" && row?.email) {
    return (<><Top back="/me/grow/supporter" title="지지자 설정" /><main><ConsentForm habitId={g.h.id} who={`${row.name ?? ""} · ${row.email}`} /></main></>);
  }
  const showForm = !sup || sp.edit === "1";
  const BADGE: Record<string, [string, string]> = { WAITING: ["확인 기다리는 중", "badge"], SENDING: ["보내는 중", "badge ink"], OFF: ["보내지 않음", "badge outline"] };
  return (
    <>
      <Top back="/me/grow?step=4" title="계획 세우기" />
      <main>
        {head}
        <section className="sect"><h2 className="t18"><span className="ab">C</span>지지자 <span className="t14 sub" style={{ fontWeight: 400 }}>선택</span></h2>
          <p className="t14 sub">내가 고른 한 사람에게 매주 지난주 성공률 숫자 하나만 메일로 보내요.</p></section>
        {showForm ? (
          <SupporterInput habitId={g.h.id} init={{ name: sup?.name ?? "", role: sup?.role ?? "", email: row?.email ?? "" }} myDomain={myDomain} />
        ) : sup && (
          <>
            <section className="sup" style={{ marginTop: "var(--s-24)" }}>
              <div className="hd"><span className="t16 strong">{sup.name} {sup.role && <span className="sub" style={{ fontWeight: 400 }}>{sup.role}</span>}</span><span className={BADGE[sup.status][1]}>{BADGE[sup.status][0]}</span></div>
              <p className="t14 sub">{sup.status === "SENDING" ? "매주 한 번 지난주 성공률을 보내요." : sup.status === "WAITING" ? (sup.sending ? "초대 메일을 보냈어요. 받는 분이 받기를 누르면 다음 주부터 보내요." : "메일 발송을 준비 중이라 아직 보내지 않았어요. 준비되면 받는 분께 초대 메일이 가요.") : "지금은 메일을 보내지 않아요."}</p>
              {sup.status === "SENDING" && sup.lastFailed && <p className="t14 sub">지난 메일을 보내지 못했어요. 다음 주에 다시 보내요.</p>}
              <SupporterStatusActions habitId={g.h.id} on={sup.mailOn} />
            </section>
            <section className="block" aria-labelledby="ss" style={{ gap: "var(--s-8)" }}>
              <h2 id="ss" className="t14 strong">상태는 세 가지로만 보여요</h2>
              <div className="dlist t14">
                <div><dt><span className="badge">확인 기다리는 중</span></dt><dd className="sub">받는 분이 아직 받기를 누르지 않았어요</dd></div>
                <div><dt><span className="badge ink">보내는 중</span></dt><dd className="sub">매주 한 번 보내요</dd></div>
                <div><dt><span className="badge outline">보내지 않음</span></dt><dd className="sub">멈췄거나, 14일이 지났거나, 받는 분이 그만 받았어요</dd></div>
              </div>
            </section>
            <div className="note t14" style={{ marginTop: "var(--s-24)" }}><i className="ic s20 i-alert" style={{ color: "var(--n-600)" }} /><div>지정을 요구받았다면 Leader Compass 운영팀에 알려 주세요. 회사에 알리지 않고 처리해요.</div></div>
          </>
        )}
        <GrowNotes />
      </main>
    </>
  );
}
