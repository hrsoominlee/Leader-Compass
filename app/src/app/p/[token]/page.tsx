import { pulseInvite, pulseMin, PULSE_QUESTIONS, PULSE_SCALE } from "@/lib/pulse";
import { submitPulse } from "../actions";

// 팀원 팀 펄스 응답(로그인 없음)
export default async function PulsePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params; const { e } = await searchParams;
  const r = await pulseInvite(token);
  const box = (t: string, d: string) => <div className="auth"><div className="card"><h1>{t}</h1><p className="sub" style={{ marginTop: 6 }}>{d}</p></div></div>;
  if (r.state === "none") return box("링크를 찾을 수 없습니다", "받은 메일의 링크를 다시 확인해 주세요.");
  if (r.state === "done") return box("응답해 주셔서 감사합니다", "답은 다른 팀원 답과 합쳐져, 누가 썼는지 알 수 없게 전달됩니다.");
  if (r.state === "closed") return box("이번 회차가 끝났습니다", "다음 회차 링크가 메일로 가면 그때 답해 주세요.");
  const { leader, org } = r.inv.round;
  return (
    <div className="me" style={{ paddingBottom: 30 }}>
      <div className="brand"><i />Leader Compass</div>
      <h1>{leader.name}님 팀 펄스</h1>
      <p className="sub" style={{ margin: "6px 0 12px" }}>{org.name} · 3문항 · 약 1분</p>
      <div className="okbox" style={{ marginBottom: 12 }}>
        {leader.name}님이 요즘 행동을 바꿔 보고 있어요. 팀원이 느끼는 변화를 2주마다 묻습니다. 답은 {pulseMin(org.minRaters)}명 이상 모이고 회차가 끝난 뒤에만 합쳐서 보여 주며, 누가 어떻게 답했는지는 리더와 HR 모두 볼 수 없습니다. 평가에는 쓰지 않습니다.
      </div>
      <form action={submitPulse} className="card">
        <input type="hidden" name="token" value={token} />
        <p className="mute">지난 2주 동안 본 모습에 가장 가까운 것을 골라 주세요.</p>
        {PULSE_QUESTIONS.map((q, i) => (
          <div className="q" key={i}>
            <div style={{ fontWeight: 600 }}>{i + 1}. {q}</div>
            <div className="likert" role="radiogroup" aria-label={q}>
              {PULSE_SCALE.map((s, v) => (
                <label key={v} title={s}><input type="radio" name={`v${i + 1}`} value={v + 1} required aria-label={s} /><span>{v + 1}</span></label>
              ))}
            </div>
            <div className="lk"><span>{PULSE_SCALE[0]}</span><span>{PULSE_SCALE[4]}</span></div>
          </div>
        ))}
        {e && <p className="err">세 문항 모두 골라 주세요.</p>}
        <button className="btn full" style={{ marginTop: 16 }}>제출하기</button>
      </form>
    </div>
  );
}
