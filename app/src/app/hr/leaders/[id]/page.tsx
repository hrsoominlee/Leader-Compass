import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, mailReady } from "@/lib/mail";
import { leaderProfile } from "@/lib/profile";
import { Flash, type SP } from "@/components/Flash";
import { SourceChip } from "@/components/SourceChip";
import { resendInvite, updateLeader } from "../../actions";

export default async function Leader({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  const l = await db.user.findFirst({ where: { id, orgId: hr.orgId, role: "LEADER" } });
  if (!l) notFound();
  const p = await leaderProfile(l.id);
  return (
    <>
      <h1>{l.name}</h1>
      <p className="sub">{l.title} · {l.email}</p>
      <Flash {...sp} />
      <div className="grid2">
        <div className="card">
          <h2>요약</h2>
          {p.empty ? <p className="sub">아직 반영된 결과가 없습니다.</p> : (
            <div className="stack">
              <div className="chips">{p.sources.map((s) => <SourceChip key={s} s={s} />)}</div>
              <div><span className="mute">강점</span><div className="chips">{p.strong.map((x) => <span key={x.dim} className="chip ok">{x.label}</span>)}</div></div>
              <div><span className="mute">개발 영역</span><div className="chips">{p.dev.map((x) => <span key={x.dim} className="chip warn">{x.label}</span>)}</div></div>
              <p className="mute">점수와 팀원 코멘트는 리더 본인 앱에서만 자세히 보입니다. 결과는 육성에만 씁니다.</p>
              {hr.org.chatLogging && <a className="btn gh sm" href={`/hr/leaders/${l.id}/chat`}>코칭 대화 보기 (기록 정책 켜짐)</a>}
            </div>
          )}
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
    </>
  );
}
