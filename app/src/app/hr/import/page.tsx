import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, type SP } from "@/components/Flash";
import { uploadImport } from "../actions";

export default async function ImportPage({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const list = await db.importBatch.findMany({ where: { orgId: hr.orgId }, orderBy: { createdAt: "desc" }, take: 20 });
  return (
    <>
      <h1>진단 결과 불러오기</h1>
      <p className="sub">회사가 이미 하고 있는 리더십 진단 결과 파일을 올리세요. 양식은 회사마다 달라도 됩니다. AI가 열을 읽고 공통 영역에 맞추면, HR은 확인만 합니다.</p>
      <Flash {...sp} />
      <form className="card" action={uploadImport}>
        <label htmlFor="title">결과 이름</label>
        <input id="title" name="title" type="text" placeholder="예: 2026 리더십 역량 진단" />
        <label htmlFor="file">결과 파일 (.xlsx, .csv · 첫 줄에 열 이름, 리더 이메일이나 사번 열 필요)</label>
        <input id="file" name="file" type="file" accept=".xlsx,.csv" required />
        <button className="btn" style={{ marginTop: 14 }}>올리고 AI로 정리하기</button>
      </form>
      <h2>올린 결과</h2>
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
