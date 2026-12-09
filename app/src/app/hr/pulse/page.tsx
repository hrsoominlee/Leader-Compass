import { requireHR } from "@/lib/auth";
import { Flash, type SP } from "@/components/Flash";
import { pulseStatus, PULSE_QUESTIONS, PULSE_SCALE, PULSE_EVERY_DAYS } from "@/lib/pulse";
import { pulseAction, sendDuePulseAll } from "../actions";

const ymd = (d: Date) => new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10);

export default async function Pulse({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const { min, rows } = await pulseStatus(hr.orgId);
  const due = rows.filter((r) => r.due);
  return (
    <>
      <h1>팀 펄스</h1>
      <p className="sub">리더의 팀원이 {PULSE_EVERY_DAYS}일마다 3문항에 답합니다. 팀원이 느끼는 변화를 봅니다.</p>
      <Flash {...sp} />
      <p className="okbox" style={{ marginBottom: 14 }}>육성 전용: 회차 결과는 팀원 {min}명 이상이 답하고 회차가 끝난 뒤에만 리더 본인에게 열립니다. HR 화면에는 응답 수만 보이고, 리더별 점수와 개별 응답은 보이지 않습니다. 평가·보상·승진 판단에 쓰지 않습니다.</p>
      {due.length > 0 && (
        <form action={sendDuePulseAll} className="alert" style={{ marginBottom: 14, display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <span>보낼 차례인 리더 {due.length}명: {due.map((d) => d.name).join(", ")}</span>
          <button className="btn sm">모두 보내기</button>
        </form>
      )}
      <details className="card" style={{ marginBottom: 14 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>팀원이 받는 3문항 보기</summary>
        <ol style={{ paddingLeft: 18, marginTop: 8 }} className="stack">{PULSE_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
        <p className="mute" style={{ marginTop: 6 }}>답: {PULSE_SCALE.map((s, i) => `${i + 1} ${s}`).join(" · ")}</p>
      </details>
      {rows.length === 0 && <div className="card"><p className="sub">먼저 리더를 등록해 주세요.</p></div>}
      <div className="stack">
        {rows.map((r) => (
          <form key={r.id} className="card" action={pulseAction.bind(null, r.id, "save")} data-leader={r.name}>
            <div className="row">
              <span><b>{r.name}</b> <span className="mute">{r.title}</span></span>
              <span style={{ display: "flex", gap: 6 }}>
                {r.due && <span className="chip warn">보낼 차례</span>}
                {r.on ? <span className="chip ok">진행 중</span> : <span className="chip gray">꺼짐</span>}
              </span>
            </div>
            <p className="mute" style={{ margin: "6px 0" }}>
              {r.last ? <>마지막 발송 {ymd(r.last.sentAt)} · {r.last.no}회차 응답 {r.last.done} / {r.last.asked}명</> : "아직 보낸 회차가 없습니다."}
            </p>
            <label htmlFor={`em-${r.id}`}>팀원 이메일 (쉼표나 줄바꿈으로 구분, {min}명 이상){!r.emails.length && r.suggest.length > 0 && <span className="mute"> · 최근 설문 팀원을 채워 두었습니다</span>}</label>
            <textarea id={`em-${r.id}`} name="emails" rows={2} defaultValue={r.suggest.join(", ")} />
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              {r.on ? (
                <>
                  <button className="btn sm" formAction={pulseAction.bind(null, r.id, "send")}>이번 회차 보내기</button>
                  <button className="btn gh sm">이메일 저장</button>
                  <button className="btn gh sm" formAction={pulseAction.bind(null, r.id, "stop")}>중지</button>
                </>
              ) : (
                <>
                  <button className="btn sm" formAction={pulseAction.bind(null, r.id, "start")}>저장하고 시작(1회차 보내기)</button>
                  <button className="btn gh sm">이메일만 저장</button>
                </>
              )}
            </div>
          </form>
        ))}
      </div>
    </>
  );
}
