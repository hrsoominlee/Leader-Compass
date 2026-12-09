import { requireHR } from "@/lib/auth";
import { Flash, type SP } from "@/components/Flash";
import { pulseStatus, PULSE_QUESTIONS, PULSE_SCALE, PULSE_EVERY_DAYS } from "@/lib/pulse";
import { pulseAction, sendDuePulseAll } from "../actions";

const ymd = (d: Date) => new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10);

export default async function Pulse({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const { min, rows } = await pulseStatus(hr.orgId);
  const due = rows.filter((r) => r.due);
  const now = Date.now(), DAY = 864e5;
  // 회차 상태: 진행 중(응답 받는 중) / 끝남(다음 회차 기다림) / 보낼 차례
  const roundState = (r: (typeof rows)[number]) => {
    if (!r.last) return null;
    const left = Math.ceil((r.last.sentAt.getTime() + PULSE_EVERY_DAYS * DAY - now) / DAY);
    const open = r.last.done < r.last.asked && left > 0;
    return { open, left: Math.max(0, left) };
  };
  return (
    <>
      <h1>팀 펄스</h1>
      <p className="sub">리더의 팀원이 {PULSE_EVERY_DAYS}일마다 3문항에 답합니다. 팀원이 느끼는 변화를 봅니다.</p>
      <Flash {...sp} />
      <p className="policy" style={{ marginBottom: 14 }}><b>육성 전용:</b> 회차 결과는 팀원 {min}명 이상이 답하고 회차가 끝난 뒤에만 리더 본인에게 열립니다. HR 화면에는 응답 수만 보이고, 리더별 점수와 개별 응답은 보이지 않습니다. 평가·보상·승진 판단에 쓰지 않습니다.</p>
      {due.length > 0 && (
        <div className="alert" style={{ marginBottom: 14 }}>
          <details className="confirm" id="send-all">
            <summary style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", width: "100%" }}>
              <span>보낼 차례인 리더 {due.length}명: {due.map((d) => d.name).join(", ")}</span>
              <span className="btn sm">모두 보내기</span>
            </summary>
            <form action={sendDuePulseAll} className="box">
              <p style={{ color: "var(--ink)" }}>리더 {due.length}명의 팀원에게 다음 회차 3문항을 보냅니다. 보낸 메일은 되돌릴 수 없습니다.</p>
              <button className="btn sm">{due.length}명 보내기</button>
            </form>
          </details>
        </div>
      )}
      <details className="card" style={{ marginBottom: 14 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>팀원이 받는 3문항 보기</summary>
        <ol style={{ paddingLeft: 18, marginTop: 8 }} className="stack">{PULSE_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
        <p className="mute" style={{ marginTop: 6 }}>답: {PULSE_SCALE.map((s, i) => `${i + 1} ${s}`).join(" · ")}</p>
      </details>
      {rows.length === 0 && <div className="card"><p className="sub">먼저 리더를 등록해 주세요.</p></div>}
      <div className="stack">
        {rows.map((r) => { const st = roundState(r); return (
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
            {r.on && st && (
              <p className="status" style={{ marginTop: 8 }} data-state={r.due ? "due" : st.open ? "open" : "wait"}>
                {r.due ? <b>{r.last!.no + 1}회차 보낼 차례</b> : st.open ? <b>{r.last!.no}회차 진행 중</b> : <b>{r.last!.no}회차 끝남</b>}
                <span>응답 {r.last!.done} / {r.last!.asked}명</span>
                {!r.due && <span>다음 회차까지 {st.left}일</span>}
              </p>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
              {r.on ? (
                <>
                  {/* 보내기: 보낼 차례면 주 버튼, 회차가 진행 중이면 보조 버튼. 어느 쪽이든 화면 안에서 한 번 더 묻는다. */}
                  <details className="confirm" data-confirm="send">
                    <summary className={r.due ? "btn sm" : "btn gh sm"}>{r.due ? `${(r.last?.no ?? 0) + 1}회차 보내기` : "지금 다음 회차 보내기"}</summary>
                    <div className="box">
                      <p>{st?.open
                        ? <>지금 보내면 {r.last!.no}회차(응답 {r.last!.done} / {r.last!.asked}명)가 끝납니다. 응답이 {min}명 미만이면 그 회차 결과는 리더에게도 가려집니다.</>
                        : <>팀원에게 {(r.last?.no ?? 0) + 1}회차 3문항을 보냅니다. 보낸 메일은 되돌릴 수 없습니다.</>}</p>
                      <button className="btn sm" formAction={pulseAction.bind(null, r.id, "send")}>{(r.last?.no ?? 0) + 1}회차 보내기</button>
                    </div>
                  </details>
                  <button className="btn gh sm">이메일 저장</button>
                  <details className="confirm" data-confirm="stop">
                    <summary className="btn gh sm">중지</summary>
                    <div className="box danger">
                      <p>{r.name}님 팀 펄스를 멈출까요? 다음 회차가 가지 않습니다. 지금까지 결과는 남습니다.</p>
                      <button className="btn danger solid sm" formAction={pulseAction.bind(null, r.id, "stop")}>멈추기</button>
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <button className="btn sm" formAction={pulseAction.bind(null, r.id, "start")}>저장하고 시작(1회차 보내기)</button>
                  <button className="btn gh sm">이메일만 저장</button>
                </>
              )}
            </div>
          </form>
        ); })}
      </div>
    </>
  );
}
