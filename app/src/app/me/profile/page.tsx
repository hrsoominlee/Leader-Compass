import { Top } from "@/components/lc/Top";
import { requireLeader } from "@/lib/auth";
import { leaderProfile } from "@/lib/profile";
import { confirmedDiags, synthesis, KIND_LABEL } from "@/lib/diagnostics";
import { withAi } from "@/lib/ai-limits";

export default async function MyProfile() {
  const u = await requireLeader();
  const ds = await confirmedDiags(u.id);
  if (!ds.length) return <><Top back="/me" title="내 프로필" /><main><div className="card" style={{ marginTop: 12 }}><p className="sub">아직 HR이 확인한 진단이 없어요. 진단 결과가 올라오거나 설문이 마감되면 여기에 나타납니다.</p></div></main></>;
  const [syn, p] = await Promise.all([withAi({ orgId: u.orgId, userId: u.id, kind: "synthesis" }, () => synthesis(u, ds)), leaderProfile(u.id)]);
  return (
    <>
      <Top back="/me" title="내 프로필" /><main>
      <p className="sub" style={{ margin: "6px 0 12px" }}>받은 진단 {ds.length}개. 진단이 쌓일수록 더 선명해집니다.</p>
      {ds.length > 1 && (
        <div className="card" style={{ border: "1.5px solid #CFE5DD" }}>
          <h3>진단을 함께 보면</h3>
          {syn ? <p style={{ whiteSpace: "pre-wrap" }}>{syn}</p> : <p className="sub">AI 코치가 연결되면 진단 사이를 잇는 해석이 여기에 나옵니다.</p>}
        </div>
      )}
      {ds.map((d) => (
        <div className="card" key={d.id}>
          <div className="row"><h3 style={{ margin: 0 }}>{d.name}</h3><span className="mute">{d.takenOn} · {KIND_LABEL[d.kind]}</span></div>
          {d.strengths.length > 0 && <><p className="mute" style={{ marginTop: 10 }}>강점</p><ul className="dl ok">{d.strengths.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {d.devAreas.length > 0 && <><p className="mute" style={{ marginTop: 10 }}>개발 영역</p><ul className="dl warn">{d.devAreas.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {d.risks.length > 0 && <><p className="mute" style={{ marginTop: 10 }}>압박 상황에서 나올 수 있는 행동</p><ul className="dl bad">{d.risks.map((x) => <li key={x}>{x}</li>)}</ul></>}
        </div>
      ))}
      {!p.empty && (
        <div className="card">
          <h3>설문 점수 <span className="mute">5점 · 막대는 팀원 평균, 검은 선은 본인</span></h3>
          {p.items.filter((x) => x.others != null).map((x) => (
            <div className="bar" key={x.dim}>
              <span>{x.label}</span>
              <div className="t"><div className={`f ${x.others! < 3.2 ? "lo" : ""}`} style={{ width: `${(x.others! / 5) * 100}%` }} />{x.self != null && <i className="d" style={{ left: `calc(${(x.self / 5) * 100}% - 2px)` }} />}</div>
              <b>{x.others}</b>
            </div>
          ))}
        </div>
      )}
      {p.comments.length > 0 && <div className="card"><h3>팀원 코멘트 <span className="mute">익명</span></h3>{p.comments.map((c, i) => <div className="quote" key={i}>{c}</div>)}</div>}
      <p className="mute">이 결과는 내 성장을 돕는 데만 씁니다.</p>
    </main></>
  );
}
