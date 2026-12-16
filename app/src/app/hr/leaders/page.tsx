import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash } from "@/components/Flash";
import { addLeader } from "../actions";
import { stageText } from "../stage";

type SPF = Promise<{ m?: string; e?: string; f?: string }>;
const FILTERS = [["all", "전체"], ["invite", "초대 대기"], ["nohabit", "과제 고르는 중"], ["run", "실행 중"]] as const;

export default async function Leaders({ searchParams }: { searchParams: SPF }) {
  const hr = await requireHR(); const sp = await searchParams;
  const all = await db.user.findMany({
    where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { createdAt: "desc" },
    select: { id: true, name: true, title: true, email: true, jd: true, passwordHash: true, habits: { where: { active: true }, take: 1, select: { state: true, startedAt: true, newB: true } }, diagnostics: { select: { status: true } } },
  });
  const kind = (l: (typeof all)[number]) => (!l.passwordHash ? "invite" : !l.habits[0] ? "nohabit" : "run");
  const f = FILTERS.some(([k]) => k === sp.f) ? sp.f! : "all";
  const count = (k: string) => (k === "all" ? all.length : all.filter((l) => kind(l) === k).length);
  const leaders = f === "all" ? all : all.filter((l) => kind(l) === f);
  return (
    <>
      <div className="head">
        <div><h1>리더 <span className="sub" style={{ fontWeight: 400 }}>{all.length}</span></h1></div>
        <div className="acts">
          <Link className="btn gh" href="/hr/import"><i className="ic s16 i-upload" />결과지 올리기</Link>
          <Link className="btn primary" href="#add"><i className="ic s16 i-plus" />리더 등록</Link>
        </div>
      </div>
      <Flash {...sp} />
      <nav className="segl" aria-label="상태 필터">
        {FILTERS.map(([k, t]) => <Link key={k} href={k === "all" ? "/hr/leaders" : `/hr/leaders?f=${k}`} className={f === k ? "on" : undefined} aria-current={f === k ? "true" : undefined}>{t}<span className="n">{count(k)}</span></Link>)}
      </nav>
      <table className="t">
        <thead><tr><th className="sort">리더</th><th>직책</th><th>진단</th><th>JD</th><th>성장 계획</th><th>상태</th></tr></thead>
        <tbody>
          {leaders.length === 0 && <tr><td colSpan={6} className="dim">{all.length === 0 ? "아직 등록한 리더가 없습니다. 아래에서 첫 리더를 등록해 주세요." : "이 조건에 맞는 리더가 없습니다."}</td></tr>}
          {leaders.map((l) => {
            const ok = l.diagnostics.filter((d) => d.status === "CONFIRMED").length, rv = l.diagnostics.length - ok, h = l.habits[0];
            return (
              <tr key={l.id}>
                <td><div className="two"><Link href={`/hr/leaders/${l.id}`} className="strong">{l.name}</Link><span className="s">{l.email}</span></div></td>
                <td>{l.title || <span className="dim">–</span>}</td>
                <td>{ok + rv === 0 ? <span className="dim">없음</span> : <><span className="num">확정 {ok}</span>{rv > 0 && <> · <span className="st warn">확인 전 {rv}</span></>}</>}</td>
                <td>{l.jd ? "있음" : <span className="dim">없음</span>}</td>
                <td>{h ? <span className="st ink">{stageText(h)}</span> : <span className="st hollow">{l.passwordHash ? "과제 고르는 중" : "시작 전"}</span>}</td>
                <td>{l.passwordHash ? <span className="st ok">사용 중</span> : <span className="st warn">초대 수락 대기</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="tfoot"><span>{all.length}명 중 {leaders.length}명</span></div>

      <section className="sec" id="add" aria-labelledby="add-t">
        <div className="sh2"><h2 id="add-t">리더 등록</h2><span className="sub">이름과 이메일을 넣으면 초대 메일이 나갑니다.</span></div>
        <form action={addLeader} style={{ maxWidth: 720 }}>
          <div className="grid2">
            <div><label htmlFor="name" style={{ marginTop: 0 }}>이름</label><input id="name" name="name" type="text" required /></div>
            <div><label htmlFor="email" style={{ marginTop: 0 }}>이메일</label><input id="email" name="email" type="email" required /></div>
            <div><label htmlFor="title">직책</label><input id="title" name="title" type="text" placeholder="예: 상무 · 신사업영업본부장" /></div>
            <div><label htmlFor="empno">사번 (선택)</label><input id="empno" name="empno" type="text" /></div>
          </div>
          <label htmlFor="jd">직무기술서(JD) (선택)</label>
          <textarea id="jd" name="jd" rows={4} placeholder="이 자리의 핵심 책임을 한 줄씩 적어 주세요. AI 맞춤 문항과 코칭에 쓰입니다." />
          <button className="btn" style={{ marginTop: "var(--s-16)" }}>등록하고 초대 메일 보내기</button>
        </form>
      </section>
    </>
  );
}
