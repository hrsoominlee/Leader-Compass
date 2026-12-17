import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, type SP } from "@/components/Flash";
import { SourceChip } from "@/components/SourceChip";

const ST = { DRAFT: ["준비 중", "gray"], LIVE: ["진행 중", ""], CLOSED: ["마감", "ok"] } as const;

export default async function Surveys({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const list = await db.survey.findMany({ where: { orgId: hr.orgId }, orderBy: { createdAt: "desc" }, include: { _count: { select: { targets: true, questions: true } } } });
  return (
    <>
      <h1>설문</h1>
      <p className="sub">AI 맞춤 문항이나 직접 만든 문항을 리더와 팀원에게 보내고 응답을 모읍니다.</p>
      <Flash {...sp} />
      <div className="row" style={{ marginBottom: 14, justifyContent: "flex-start" }}>
        <Link className="btn" href="/hr/surveys/new?source=AI">AI로 맞춤 문항 만들기</Link>
        <Link className="btn gh" href="/hr/surveys/new?source=HR">문항 직접 만들어 보내기</Link>
      </div>
      <div className="tblwrap">
        <table className="t">
          <thead><tr><th>설문</th><th>방법</th><th>문항</th><th>리더</th><th>상태</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="mute">아직 만든 설문이 없습니다.</td></tr>}
            {list.map((s) => (
              <tr key={s.id}><td><Link href={`/hr/surveys/${s.id}`}><b>{s.title}</b></Link><br /><span className="mute">{s.createdAt.toLocaleDateString("ko-KR")}</span></td>
                <td><SourceChip s={s.source} /></td><td>{s._count.questions}개</td><td>{s._count.targets}명</td>
                <td><span className={`chip ${ST[s.status][1]}`}>{ST[s.status][0]}</span></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
