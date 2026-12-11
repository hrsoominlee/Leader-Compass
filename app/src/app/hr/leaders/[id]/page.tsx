import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, mailReady } from "@/lib/mail";
import { KIND_LABEL } from "@/lib/diagnostics";
import { DiagUpload } from "@/components/DiagUpload";
import Link from "next/link";
import { Flash, type SP } from "@/components/Flash";
import { resendInvite, updateLeader } from "../../actions";

export default async function Leader({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  const l = await db.user.findFirst({ where: { id, orgId: hr.orgId, role: "LEADER" } });
  if (!l) notFound();
  const ds = await db.diagnostic.findMany({ where: { leaderId: l.id }, orderBy: { createdAt: "desc" } });
  return (
    <>
      <h1>{l.name}</h1>
      <p className="sub">{l.title} · {l.email}</p>
      <Flash {...sp} />
      <p className="policy" style={{ marginBottom: 14 }}><b>육성 전용:</b> 진단 결과는 {l.name}님의 성장 코칭에만 씁니다. 평가·보상·승진 판단에 쓰지 않습니다. 팀원 코멘트는 리더 본인 앱에서만 보입니다.</p>
      <div className="grid2">
        <div className="card">
          <h2>받은 진단 {ds.length}개</h2>
          {ds.length === 0 ? <p className="sub">아직 없습니다. 결과지를 올리거나 설문을 보내면 여기에 쌓입니다.</p> : (
            <div className="stack">
              {ds.map((d) => (
                <Link key={d.id} href={`/hr/diagnostics/${d.id}`} className="row" style={{ textDecoration: "none", color: "inherit", borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <span><b>{d.name}</b> <span className="mute">{d.takenOn} · {KIND_LABEL[d.kind]}</span></span>
                  {d.status === "CONFIRMED" ? <span className="chip ok">확인됨</span> : <span className="chip warn">확인 필요</span>}
                </Link>
              ))}
            </div>
          )}
          {hr.org.chatLogging && <a className="btn gh sm" style={{ marginTop: 10 }} href={`/hr/leaders/${l.id}/chat`}>코칭 대화 보기 (기록 정책 켜짐)</a>}
          {!l.passwordHash && (
            <div style={{ marginTop: 14 }}>
              <p className="mute">아직 초대를 수락하지 않았습니다.{l.inviteToken && !mailReady() && <> 링크를 직접 전달해도 됩니다.<span className="copy">{appUrl()}/invite/{l.inviteToken}</span></>}</p>
              <form action={resendInvite}><input type="hidden" name="id" value={l.id} /><button className="btn gh sm" style={{ marginTop: 8 }}>초대 메일 다시 보내기</button></form>
            </div>
          )}
        </div>
        <form className="card" action={updateLeader}>
          <h2>정보 고치기</h2>
          <input type="hidden" name="id" value={l.id} />
          <label htmlFor="name">이름</label><input id="name" name="name" type="text" defaultValue={l.name} />
          <label htmlFor="title">직책</label><input id="title" name="title" type="text" defaultValue={l.title} />
          <label htmlFor="empno">사번</label><input id="empno" name="empno" type="text" defaultValue={l.employeeNo ?? ""} />
          <label htmlFor="jd">직무기술서(JD)</label><textarea id="jd" name="jd" rows={6} defaultValue={l.jd} />
          <button className="btn" style={{ marginTop: 14 }}>저장</button>
        </form>
      </div>
      <div style={{ marginTop: 14 }}><DiagUpload leaderId={l.id} back={`/hr/leaders/${l.id}`} /></div>
    </>
  );
}
