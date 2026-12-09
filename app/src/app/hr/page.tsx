import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { METHODS } from "@/lib/methods";



export default async function Dashboard() {
  const hr = await requireHR();
  const [leaders, live, withData, pending] = await Promise.all([
    db.user.count({ where: { orgId: hr.orgId, role: "LEADER" } }),
    db.survey.count({ where: { orgId: hr.orgId, status: "LIVE" } }),
    db.leaderScore.groupBy({ by: ["leaderId"], where: { orgId: hr.orgId } }),
    db.user.count({ where: { orgId: hr.orgId, role: "LEADER", passwordHash: null } }),
  ]);
  return (
    <>
      <h1>대시보드</h1>
      <p className="sub">세 버튼은 함께 쓸 수 있습니다. 한 리더에게 여러 결과가 모이면 리더 앱에서 하나로 합쳐 코칭합니다.</p>
      <div className="grid3" style={{ marginBottom: 18 }}>
        {METHODS.map((m) => (
          <Link key={m.href} href={m.href} className="mcard" style={{ ["--c" as string]: m.c }}>
            <span className="mi">{m.i}</span><small>{m.when}</small><b>{m.b}</b><span>{m.d}</span><em>시작하기 →</em>
          </Link>
        ))}
      </div>
      <div className="kpis">
        <div className="kpi"><div className="l">등록한 리더</div><div className="v">{leaders}명</div></div>
        <div className="kpi"><div className="l">결과가 있는 리더</div><div className="v">{withData.length}명</div></div>
        <div className="kpi"><div className="l">진행 중 설문</div><div className="v">{live}건</div></div>
        <div className="kpi"><div className="l">초대 수락 대기</div><div className="v">{pending}명</div></div>
      </div>
      {leaders === 0 && <div className="card"><h3>먼저 리더를 등록해 주세요</h3><p className="sub">리더 이름과 이메일을 넣으면 초대 메일이 나갑니다.</p><Link className="btn" href="/hr/leaders" style={{ marginTop: 10 }}>리더 등록하기</Link></div>}
    </>
  );
}
