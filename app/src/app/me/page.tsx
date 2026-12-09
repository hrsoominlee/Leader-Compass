import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { leaderProfile } from "@/lib/profile";
import { Flash, type SP } from "@/components/Flash";
import { SourceChip } from "@/components/SourceChip";

export default async function MeHome({ searchParams }: { searchParams: SP }) {
  const u = await requireLeader(); const sp = await searchParams;
  const [todo, p, habit] = await Promise.all([
    db.surveyTarget.findMany({ where: { leaderId: u.id, selfDoneAt: null, survey: { status: "LIVE" } }, include: { survey: { include: { _count: { select: { questions: true } } } } } }),
    leaderProfile(u.id),
    db.habit.findFirst({ where: { leaderId: u.id, active: true } }),
  ]);
  const low = p.dev[0];
  return (
    <>
      <h1>{u.name}님, 안녕하세요</h1>
      <p className="sub" style={{ marginBottom: 14 }}>{u.title}</p>
      <Flash {...sp} />
      {todo.map((t) => (
        <Link key={t.id} href={`/me/survey/${t.id}`} className="card" style={{ display: "block", textDecoration: "none", color: "inherit", border: "1.5px solid var(--g)" }}>
          <span className="chip">응답 요청 · HR</span>
          <h3 style={{ marginTop: 8 }}>{t.survey.title}</h3>
          <p className="mute">셀프 체크 {t.survey._count.questions}문항 · 약 3분. 팀원에게도 같은 문항이 갔어요.</p>
          <span className="btn full" style={{ marginTop: 10 }}>지금 응답하기</span>
        </Link>
      ))}
      <div className="card">
        <div className="row"><h3 style={{ margin: 0 }}>내 리더십 데이터</h3><span className="mute">육성 전용</span></div>
        {p.empty ? <p className="sub" style={{ marginTop: 8 }}>아직 결과가 없어요. HR이 진단 결과를 올리거나 설문이 마감되면 여기에 나타납니다.</p> : (
          <>
            <div className="chips" style={{ marginTop: 8 }}>{p.sources.map((s) => <SourceChip key={s} s={s} />)}</div>
            {p.sources.length > 1 && <p className="mute" style={{ marginTop: 6 }}>받은 결과 {p.sources.length}개를 합쳐서 코칭합니다.</p>}
          </>
        )}
      </div>
      {low && (
        <div className="card" style={{ border: "1.5px solid #CFE5DD" }}>
          <span className="chip">이번 주 코칭 포인트</span>
          <p style={{ marginTop: 8 }}>팀원은 &quot;{low.label}&quot;을(를) {low.others}점으로 가장 낮게 봅니다{low.self != null && <>(본인 {low.self}점)</>}. {habit ? <>지금 하고 있는 &quot;{habit.newB}&quot;를 이번 주에도 이어가 보세요.</> : <>성장 계획에서 이 영역의 행동 하나를 골라 90일 동안 바꿔 보세요.</>}</p>
          <Link href={habit ? "/me/grow" : "/me/grow"} className="btn gh sm" style={{ marginTop: 10 }}>성장 계획 보기</Link>
        </div>
      )}
      <Link href="/me/coach" className="card" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
        <b>지금 고민되는 상황이 있나요?</b><br /><span className="mute">내 결과를 바탕으로 AI 코치가 답해 드려요</span>
      </Link>
    </>
  );
}
