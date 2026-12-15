import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, type SP } from "@/components/Flash";
import { SourceChip } from "@/components/SourceChip";
import { addLeader } from "../actions";
import type { Source } from "@prisma/client";

export default async function Leaders({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const leaders = await db.user.findMany({ where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { createdAt: "desc" }, include: { scores: { select: { source: true } } } });
  return (
    <>
      <h1>리더</h1>
      <p className="sub">리더를 등록하면 초대 메일이 나갑니다. 직무기술서(JD)를 넣어 두면 AI 맞춤 문항과 코칭에 쓰입니다.</p>
      <Flash {...sp} />
      <div className="tblwrap" style={{ marginBottom: 18 }}>
        <table>
          <thead><tr><th>리더</th><th>받은 결과</th><th>JD</th><th>상태</th></tr></thead>
          <tbody>
            {leaders.length === 0 && <tr><td colSpan={4} className="mute">아직 등록한 리더가 없습니다.</td></tr>}
            {leaders.map((l) => {
              const src = [...new Set(l.scores.map((x) => x.source))] as Source[];
              return (
                <tr key={l.id}>
                  <td><Link href={`/hr/leaders/${l.id}`}><b>{l.name}</b></Link><br /><span className="mute">{l.title} · {l.email}</span></td>
                  <td><div className="chips">{src.length ? src.map((s) => <SourceChip key={s} s={s} />) : <span className="chip gray">아직 없음</span>}</div></td>
                  <td>{l.jd ? <span className="chip ok">있음</span> : <span className="chip gray">없음</span>}</td>
                  <td>{l.passwordHash ? <span className="chip ok">사용 중</span> : <span className="chip warn">초대 수락 대기</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>리더 등록</h2>
        <form action={addLeader}>
          <div className="grid2">
            <div><label htmlFor="name">이름</label><input id="name" name="name" type="text" required /></div>
            <div><label htmlFor="email">이메일</label><input id="email" name="email" type="email" required /></div>
            <div><label htmlFor="title">직책</label><input id="title" name="title" type="text" placeholder="예: 상무 · 신사업영업본부장" /></div>
            <div><label htmlFor="empno">사번 (선택)</label><input id="empno" name="empno" type="text" /></div>
          </div>
          <label htmlFor="jd">직무기술서(JD) (선택)</label>
          <textarea id="jd" name="jd" rows={4} placeholder="이 자리의 핵심 책임을 한 줄씩 적어 주세요." />
          <button className="btn" style={{ marginTop: 14 }}>등록하고 초대 메일 보내기</button>
        </form>
      </div>
    </>
  );
}
