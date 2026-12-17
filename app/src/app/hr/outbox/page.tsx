import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { isRaterLink, mailReady } from "@/lib/mail";

export default async function Outbox() {
  const hr = await requireHR();
  const list = await db.outboxMail.findMany({ where: { orgId: hr.orgId }, orderBy: { createdAt: "desc" }, take: 100 });
  const live = mailReady();
  // 초대 링크는 다시 보내면 새 링크로 바뀌고, 비밀번호를 정하면 다 쓴 것이 된다. 지금 열리는 링크만 복사할 수 있게 보여 준다.
  const current = new Set((await db.user.findMany({ where: { orgId: hr.orgId, inviteToken: { not: null } }, select: { inviteToken: true } })).map((u) => u.inviteToken));
  const staleInvite = (link: string) => { const m = link.match(/\/invite\/([^/?#\s]+)/); return !!m && !current.has(m[1]); };
  return (
    <>
      <h1>보낸 메일</h1>
      <p className="sub">{live ? "초대와 설문 메일이 실제로 발송됩니다. 팀원 응답 링크는 익명 보호를 위해 이 화면에 남기지 않습니다." : "메일 발송이 아직 연결되지 않았습니다. 아래 링크를 복사해 메신저나 메일로 직접 전달할 수 있습니다."}</p>
      {!live && <p className="alert" style={{ margin: "8px 0 12px" }}>메일 연결 전 시험용: 팀원 응답 링크를 HR이 전달하면 익명성이 약해집니다.</p>}
      <div className="tblwrap">
        <table className="t">
          <thead><tr><th>일시</th><th>받는 사람</th><th>제목</th><th>링크</th><th>상태</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="mute">아직 없습니다.</td></tr>}
            {list.map((m) => (
              <tr key={m.id}><td className="mute">{m.createdAt.toLocaleString("ko-KR")}</td><td>{m.to}</td><td>{m.subject}</td>
                <td>{!m.link || (live && isRaterLink(m.link)) || (m.sentAt && m.link.includes("/invite/")) ? <span className="mute">메일로 보냄</span> : staleInvite(m.link) ? <span className="mute">지난 초대 링크(다시 보냈거나 이미 가입함)</span> : <span className="copy">{m.link}</span>}</td>
                <td>{m.sentAt ? <span className="chip ok">발송됨</span> : m.error ? <span className="chip bad" title={m.error}>실패</span> : <span className="chip gray">직접 전달</span>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
