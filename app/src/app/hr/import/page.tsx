import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, type SP } from "@/components/Flash";
import { DiagUpload } from "@/components/DiagUpload";
import { uploadImport } from "../actions";

export default async function ImportPage({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const [list, leaders, review] = await Promise.all([
    db.importBatch.findMany({ where: { orgId: hr.orgId }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.user.findMany({ where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { name: "asc" }, select: { id: true, name: true, title: true } }),
    db.diagnostic.findMany({ where: { orgId: hr.orgId, status: "REVIEW" }, include: { leader: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <h1>진단 결과 불러오기</h1>
      <p className="sub">리더가 이미 받은 진단이 있으면 무엇이든 넣을 수 있습니다. 한 리더에게 진단이 여러 개 쌓이면, 리더 앱이 진단 사이를 이어서 해석합니다.</p>
      <Flash {...sp} />
      <p className="policy" style={{ marginBottom: 14 }}><b>육성 전용:</b> 올린 결과는 리더 성장 코칭에만 씁니다. 평가·보상·승진 판단에 쓰지 않습니다.</p>
      {review.length > 0 && (
        <div className="card" style={{ border: "1.5px solid #F2C94C" }}>
          <h3>확인을 기다리는 결과지 {review.length}건</h3>
          <ul className="stack" style={{ paddingLeft: 18 }}>{review.map((d) => <li key={d.id}><Link href={`/hr/diagnostics/${d.id}`}>{d.leader.name} · {d.name}</Link></li>)}</ul>
        </div>
      )}
      <div className="grid2">
        {leaders.length ? <DiagUpload leaders={leaders} back="/hr/import" /> : <div className="card"><h3>결과지 올리기</h3><p className="sub">먼저 리더를 등록해 주세요.</p><Link className="btn gh sm" href="/hr/leaders">리더 등록하기</Link></div>}
        <form className="card" action={uploadImport}>
          <h3>여러 리더 점수 한 번에 (엑셀)</h3>
          <p className="sub">한 줄에 리더 한 명씩 점수가 들어 있는 파일이면, AI가 열을 읽고 공통 영역에 맞춥니다. HR은 확인만 합니다.</p>
          <label htmlFor="title">결과 이름</label>
          <input id="title" name="title" type="text" placeholder="예: 2026 사내 리더십 진단" />
          <label htmlFor="file">결과 파일 (.xlsx, .csv · 첫 줄에 열 이름, 리더 이메일이나 사번 열 필요)</label>
          <input id="file" name="file" type="file" accept=".xlsx,.csv" required />
          <button className="btn" style={{ marginTop: 14 }}>올리고 AI로 정리하기</button>
        </form>
      </div>
      <h2>엑셀로 올린 결과</h2>
      <div className="tblwrap">
        <table>
          <thead><tr><th>일자</th><th>이름</th><th>파일</th><th>상태</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={4} className="mute">아직 없습니다.</td></tr>}
            {list.map((b) => (
              <tr key={b.id}><td>{b.createdAt.toLocaleDateString("ko-KR")}</td><td><Link href={`/hr/import/${b.id}`}>{b.title}</Link></td><td className="mute">{b.fileName}</td>
                <td>{b.status === "APPLIED" ? <span className="chip ok">반영됨</span> : <span className="chip warn">확인 필요</span>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
