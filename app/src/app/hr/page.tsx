import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { METHODS } from "@/lib/methods";
import { Flash, type SP } from "@/components/Flash";
import { answerInquiry } from "./actions";
import { pulseStatus } from "@/lib/pulse";



export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const [leaders, live, withData, pending, asks, review, pulse] = await Promise.all([
    db.user.count({ where: { orgId: hr.orgId, role: "LEADER" } }),
    db.survey.count({ where: { orgId: hr.orgId, status: "LIVE" } }),
    db.diagnostic.groupBy({ by: ["leaderId"], where: { orgId: hr.orgId, status: "CONFIRMED" } }),
    db.user.count({ where: { orgId: hr.orgId, role: "LEADER", passwordHash: null } }),
    db.inquiry.findMany({ where: { orgId: hr.orgId, answeredAt: null }, include: { leader: true }, orderBy: { createdAt: "asc" } }),
    db.diagnostic.count({ where: { orgId: hr.orgId, status: "REVIEW" } }),
    pulseStatus(hr.orgId),
  ]);
  const pulseDue = pulse.rows.filter((r) => r.due).length;
  return (
    <>
      <h1>대시보드</h1>
      <p className="sub">세 버튼은 함께 쓸 수 있습니다. 한 리더에게 진단이 여러 개 모이면 리더 앱이 진단 사이를 이어서 코칭합니다.</p>
      <Flash {...sp} />
      {review > 0 && <Link href="/hr/import" className="alert" style={{ display: "block", marginBottom: 12 }}>확인을 기다리는 결과지 {review}건이 있습니다. 확인해야 리더에게 보입니다.</Link>}
      {pulseDue > 0 && <Link href="/hr/pulse" className="alert" style={{ display: "block", marginBottom: 12 }}>팀 펄스 보낼 차례인 리더가 {pulseDue}명 있습니다. 마지막 발송 뒤 14일이 지났습니다.</Link>}
      {asks.map((q) => (
        <form key={q.id} action={answerInquiry} className="card" style={{ border: "1.5px solid #F2C94C" }}>
          <input type="hidden" name="id" value={q.id} />
          <span className="chip warn">리더 문의 · {q.leader.name}</span>
          <p style={{ margin: "8px 0" }}>{q.text}</p>
          <textarea name="answer" rows={3} placeholder="답을 적으면 리더 앱 홈에 보이고 메일로 알려 드립니다." aria-label="답" />
          <button className="btn sm" style={{ marginTop: 8 }}>답 보내기</button>
        </form>
      ))}
      <div className="grid3" style={{ marginBottom: 18 }}>
        {METHODS.map((m) => (
          <Link key={m.href} href={m.href} className="mcard" style={{ ["--c" as string]: m.c }}>
            <span className="mi">{m.i}</span><small>{m.when}</small><b>{m.b}</b><span>{m.d}</span><em>시작하기 →</em>
          </Link>
        ))}
      </div>
      <div className="kpis">
        <div className="kpi"><div className="l">등록한 리더</div><div className="v">{leaders}명</div></div>
        <div className="kpi"><div className="l">진단이 있는 리더</div><div className="v">{withData.length}명</div></div>
        <div className="kpi"><div className="l">진행 중 설문</div><div className="v">{live}건</div></div>
        <div className="kpi"><div className="l">초대 수락 대기</div><div className="v">{pending}명</div></div>
      </div>
      {leaders === 0 && <div className="card"><h3>먼저 리더를 등록해 주세요</h3><p className="sub">리더 이름과 이메일을 넣으면 초대 메일이 나갑니다.</p><Link className="btn" href="/hr/leaders" style={{ marginTop: 10 }}>리더 등록하기</Link></div>}
    </>
  );
}
