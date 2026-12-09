import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function Outbox() {
  const hr = await requireHR();
  const list = await db.outboxMail.findMany({ where: { orgId: hr.orgId }, orderBy: { createdAt: "desc" }, take: 100 });
  const live = !!process.env.RESEND_API_KEY;
  return (
    <>
      <h1>보낸 메일</h1>
      <p className="sub">{live ? "초대와 설문 메일이 실제로 발송됩니다." : "메일 발송이 아직 연결되지 않았습니다. 아래 링크를 복사해 메신저나 메일로 직접 전달할 수 있습니다."}</p>
      <div className="tblwrap">
        <table>
          <thead><tr><th>일시</th><th>받는 사람</th><th>제목</th><th>링크</th><th>상태</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="mute">아직 없습니다.</td></tr>}
            {list.map((m) => (
              <tr key={m.id}><td className="mute">{m.createdAt.toLocaleString("ko-KR")}</td><td>{m.to}</td><td>{m.subject}</td>
                <td>{m.sentAt && m.link.includes("/invite/") ? <span className="mute">메일로 보냄</span> : <span className="copy">{m.link}</span>}</td>
                <td>{m.sentAt ? <span className="chip ok">발송됨</span> : m.error ? <span className="chip bad" title={m.error}>실패</span> : <span className="chip gray">직접 전달</span>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
