import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, mailReady } from "@/lib/mail";
import { KIND_LABEL } from "@/lib/diagnostics";
import { DiagUpload } from "@/components/DiagUpload";
import { orgReport } from "@/lib/report";
import Link from "next/link";
import { Flash, type SP } from "@/components/Flash";
import { resendInvite, updateLeader } from "../../actions";
import { stageText } from "../../stage";

export default async function Leader({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  const l = await db.user.findFirst({ where: { id, orgId: hr.orgId, role: "LEADER" } });
  if (!l) notFound();
  const [ds, habit, rep] = await Promise.all([
    db.diagnostic.findMany({ where: { leaderId: l.id }, orderBy: { createdAt: "desc" } }),
    db.habit.findFirst({ where: { leaderId: l.id, orgId: hr.orgId, active: true }, select: { state: true, startedAt: true, newB: true } }),
    orgReport(hr.orgId),
  ]);
  const days = rep.rows.find((r) => r.id === l.id)?.days ?? 0;
  const created = new Date(l.createdAt.getTime() + 9 * 36e5);
  return (
    <>
      <div className="who-head">
        <span className="avatar" aria-hidden="true">{l.name.slice(-2)}</span>
        <div style={{ flex: 1 }}>
          <h1>{l.name}</h1>
          <div className="meta">
            {l.title && <span>{l.title}</span>}
            <span>{l.email}</span>
            {l.passwordHash ? <span className="st ok">초대 수락</span> : <span className="st warn">초대 수락 대기</span>}
          </div>
        </div>
        <div className="acts"><Link className="btn gh" href="#upload"><i className="ic s16 i-upload" />결과지 올리기</Link></div>
      </div>
      <Flash {...sp} />
      <p className="policy" style={{ marginBottom: "var(--s-32)" }}><b>육성 전용:</b> 진단 결과는 {l.name}님의 성장 코칭에만 씁니다. 평가·보상·승진 판단에 쓰지 않습니다. 팀원 코멘트는 리더 본인 앱에서만 보입니다.</p>
      <div className="cols">
        <div>
          <section aria-labelledby="gp-t">
            <div className="sh2"><h2 id="gp-t">성장 계획</h2>{habit && <span className="sub">{stageText(habit)}</span>}</div>
            {habit ? (
              <>
                <p className="t18" style={{ fontWeight: 600 }}>{habit.newB}</p>
                <div className="rec7"><span className="sub">최근 7일 기록</span><span className="num strong">{days > 0 ? `${days}일` : "없음"}</span><span className="fine">기록 여부만 보입니다</span></div>
              </>
            ) : <p className="sub">{l.passwordHash ? "아직 행동 과제를 고르지 않았습니다." : "초대를 수락하면 행동 과제를 고를 수 있습니다."}</p>}
          </section>

          <section className="sec" aria-labelledby="dg-t">
            <div className="sh2"><h2 id="dg-t">받은 진단 <span className="sub" style={{ fontWeight: 400 }}>{ds.length}</span></h2></div>
            {ds.length === 0 ? <p className="sub">아직 없습니다. 결과지를 올리거나 설문을 보내면 여기에 쌓입니다.</p> : (
              <table className="t">
                <thead><tr><th>진단</th><th>받은 시기</th><th>방식</th><th>상태</th></tr></thead>
                <tbody>
                  {ds.map((d) => (
                    <tr key={d.id}>
                      <td className="nm"><Link href={`/hr/diagnostics/${d.id}`}>{d.name}</Link></td>
                      <td>{d.takenOn || <span className="dim">–</span>}</td>
                      <td>{KIND_LABEL[d.kind]}</td>
                      <td>{d.status === "CONFIRMED" ? <span className="st ok">확정 · 리더에게 보임</span> : <span className="st warn">확인 필요</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {hr.org.chatLogging && <a className="btn gh sm" style={{ marginTop: "var(--s-16)" }} href={`/hr/leaders/${l.id}/chat`}>코칭 대화 보기 (기록 정책 켜짐)</a>}
          </section>

          <section className="sec" id="upload"><DiagUpload leaderId={l.id} back={`/hr/leaders/${l.id}`} /></section>
        </div>

        <aside>
          <form action={updateLeader}>
            <div className="sh2"><h2>정보 고치기</h2></div>
            <input type="hidden" name="id" value={l.id} />
            <label htmlFor="name" style={{ marginTop: 0 }}>이름</label><input id="name" name="name" type="text" defaultValue={l.name} />
            <label htmlFor="title">직책</label><input id="title" name="title" type="text" defaultValue={l.title} />
            <label htmlFor="empno">사번</label><input id="empno" name="empno" type="text" defaultValue={l.employeeNo ?? ""} />
            <label htmlFor="jd">직무기술서(JD)</label><textarea id="jd" name="jd" rows={6} defaultValue={l.jd} />
            <button className="btn" style={{ marginTop: "var(--s-16)" }}>저장</button>
          </form>
          <dl className="dlist" style={{ marginTop: "var(--s-32)" }}>
            <dt>등록</dt><dd>{created.getUTCMonth() + 1}월 {created.getUTCDate()}일</dd>
          </dl>
          {!l.passwordHash && (
            <div style={{ marginTop: "var(--s-24)" }}>
              <p className="sub">아직 초대를 수락하지 않았습니다.{l.inviteToken && !mailReady() && <> 링크를 직접 전달해도 됩니다.<span className="copy" style={{ marginTop: "var(--s-8)" }}>{appUrl()}/invite/{l.inviteToken}</span></>}</p>
              <form action={resendInvite}><input type="hidden" name="id" value={l.id} /><button className="btn gh sm" style={{ marginTop: "var(--s-8)" }}>초대 메일 다시 보내기</button></form>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
