import { requireLeader } from "@/lib/auth";
import { leaderProfile } from "@/lib/profile";
import { SourceChip } from "@/components/SourceChip";

export default async function MyProfile() {
  const u = await requireLeader();
  const p = await leaderProfile(u.id);
  if (p.empty) return <><h1>내 프로필</h1><div className="card" style={{ marginTop: 12 }}><p className="sub">아직 결과가 없어요. HR이 진단 결과를 올리거나 설문이 마감되면 여기에 나타납니다.</p></div></>;
  return (
    <>
      <h1>내 프로필</h1>
      <div className="chips" style={{ margin: "8px 0 12px" }}>{p.sources.map((s) => <SourceChip key={s} s={s} />)}</div>
      <div className="card">
        <h3>한눈에 보기</h3>
        <p className="mute">강점</p><div className="chips">{p.strong.map((x) => <span key={x.dim} className="chip ok">{x.label}</span>)}</div>
        <p className="mute" style={{ marginTop: 10 }}>개발 영역</p><div className="chips">{p.dev.map((x) => <span key={x.dim} className="chip warn">{x.label}</span>)}</div>
        {p.blind.length > 0 && <><p className="mute" style={{ marginTop: 10 }}>내 생각과 팀원 생각의 차이가 큰 곳</p><div className="chips">{p.blind.map((x) => <span key={x.dim} className="chip bad">{x.label} (본인 {x.self} · 팀원 {x.others})</span>)}</div></>}
      </div>
      <div className="card">
        <h3>영역별 점수 <span className="mute">5점 · 막대는 팀원 평균, 검은 선은 본인</span></h3>
        {p.items.filter((x) => x.others != null).map((x) => (
          <div className="bar" key={x.dim}>
            <span>{x.label}</span>
            <div className="t"><div className={`f ${x.others! < 3.2 ? "lo" : ""}`} style={{ width: `${(x.others! / 5) * 100}%` }} />{x.self != null && <i className="d" style={{ left: `calc(${(x.self / 5) * 100}% - 2px)` }} />}</div>
            <b>{x.others}</b>
          </div>
        ))}
      </div>
      {p.comments.length > 0 && <div className="card"><h3>팀원 코멘트 <span className="mute">익명</span></h3>{p.comments.map((c, i) => <div className="quote" key={i}>{c}</div>)}</div>}
      <p className="mute">이 결과는 내 성장을 돕는 데만 씁니다.</p>
    </>
  );
}
