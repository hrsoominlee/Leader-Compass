import { requireHR } from "@/lib/auth";
import { orgReport, pct, MIN_GROUP, type Week } from "@/lib/report";
import { orgPulsePrePost, PULSE_SHORT } from "@/lib/pulse";
import { orgFeedbackSummary, FEEDBACK_MIN_LEADERS } from "@/lib/chat-feedback";

function Trend({ weeks }: { weeks: Week[] }) {
  const W = 720, H = 200, top = 16, bottom = 36, left = 36, bw = (W - left) / weeks.length;
  const y = (r: number) => top + (H - top - bottom) * (1 - r / 100);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="주간 성공률 추이" style={{ display: "block" }}>
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line x1={left} x2={W} y1={y(g)} y2={y(g)} stroke="#EEF0F3" />
          <text x={left - 6} y={y(g) + 4} fontSize="11" textAnchor="end" fill="#8A94A3">{g}%</text>
        </g>
      ))}
      <line x1={left} x2={W} y1={y(70)} y2={y(70)} stroke="#B9C2CE" strokeDasharray="4 4" />
      <text x={left + 4} y={y(70) - 4} fontSize="10.5" textAnchor="start" fill="#8A94A3">유지 기준 70%</text>
      {weeks.map((w, i) => {
        const x = left + i * bw + bw * 0.2, cw = bw * 0.6, base = y(0);
        return (
          <g key={w.start}>
            {w.rate != null && <rect x={x} y={y(w.rate)} width={cw} height={base - y(w.rate)} rx="4" fill={w.rate >= 70 ? "#16A085" : "#E8590C"}><title>{`${w.label} 주 · 성공률 ${w.rate}% · 기록한 리더 ${w.leaders}명`}</title></rect>}
            {w.rate != null && <text x={x + cw / 2} y={y(w.rate) - 4} fontSize="11" fontWeight="700" textAnchor="middle" fill="#1F2933">{w.rate}</text>}
            {w.hidden && <text x={x + cw / 2} y={base - 6} fontSize="10.5" textAnchor="middle" fill="#8A94A3">가림</text>}
            <text x={x + cw / 2} y={H - bottom + 16} fontSize="11" textAnchor="middle" fill="#5B6573">{w.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default async function Report() {
  const hr = await requireHR();
  const [r, pp, fb] = await Promise.all([orgReport(hr.orgId), orgPulsePrePost(hr.orgId, MIN_GROUP), orgFeedbackSummary(hr.orgId)]);
  const shown = r.weeks.filter((w) => w.rate != null).length;
  const hiddenN = r.weeks.filter((w) => w.hidden).length;
  return (
    <>
      <h1>성과 리포트</h1>
      <p className="sub">회사 전체를 합친 숫자만 보여 줍니다. 리더의 기록 메모, 코칭 대화, 팀원 개별 응답은 이 화면에 나오지 않습니다.</p>
      <p className="okbox" style={{ marginBottom: 16 }}>육성 전용: 이 리포트는 프로그램 운영을 돕기 위한 것입니다. 리더 평가·보상·승진 판단에 쓰지 않습니다.</p>

      <h2>참여율</h2>
      <div className="kpis">
        <div className="kpi"><div className="l">등록한 리더</div><div className="v">{r.total}명</div></div>
        <div className="kpi"><div className="l">초대 수락</div><div className="v">{pct(r.accepted, r.total)}%</div><div className="mute">{r.accepted} / {r.total}명</div></div>
        <div className="kpi"><div className="l">이용 안내 동의</div><div className="v">{pct(r.consented, r.total)}%</div><div className="mute">{r.consented} / {r.total}명</div></div>
        <div className="kpi"><div className="l">행동 과제 시작</div><div className="v">{pct(r.started, r.total)}%</div><div className="mute">{r.started} / {r.total}명 · 최근 7일 기록 {r.recording}명</div></div>
      </div>

      <div className="card" id="trend">
        <div className="row"><h2 style={{ margin: 0 }}>주간 성공률 추이</h2>{r.rate4 != null ? <span className="chip">최근 4주 {r.rate4}% · 리더 {r.leaders4}명</span> : <span className="chip gray">최근 4주 합산 가림</span>}</div>
        <p className="mute" style={{ margin: "6px 0 10px" }}>최근 12주, 월요일 시작. 성공률 = 했어요 ÷ (했어요 + 못 했어요). &quot;상황 없었어요&quot;는 빼고 셉니다. 한 주에 기록한 리더가 {MIN_GROUP}명 미만이면 개인이 드러날 수 있어 그 주는 가립니다.</p>
        {shown === 0 ? (
          <p className="note">{hiddenN > 0 ? `기록한 리더가 ${MIN_GROUP}명 이상인 주가 아직 없어 성공률을 가렸습니다. 리더 ${MIN_GROUP}명 이상이 기록하면 열립니다.` : "아직 기록이 없습니다. 리더가 성장 계획에서 행동을 고르고 기록하면 여기에 쌓입니다."}</p>
        ) : <Trend weeks={r.weeks} />}
      </div>

      <div className="card">
        <h2 style={{ margin: 0 }}>90일 전후 팀 펄스</h2>
        <p className="mute" style={{ margin: "6px 0 10px" }}>행동 과제를 시작할 무렵 회차(시작 전후 14일)와 90일 무렵 회차(76~104일)를 리더별로 짝지어 회사 전체로 합칩니다. 1~5점 평균. 두 회차 모두 팀원 {pp.min}명 이상 답한 리더만 셉니다.</p>
        {pp.hidden || !pp.pre || !pp.post ? (
          <p className="note">{pp.paired + pp.waiting === 0 ? "팀 펄스가 쌓이면 열립니다. " : ""}{pp.paired > 0 ? `비교할 수 있는 리더가 ${pp.paired}명이라 개인이 드러날 수 있어 가렸습니다. ` : ""}리더 {pp.minLeaders}명 이상이 시작 무렵과 90일 무렵 회차를 모두 채우면 열립니다.{pp.waiting > 0 ? ` 지금 시작 무렵 회차만 있는 리더 ${pp.waiting}명은 90일 무렵 회차를 기다리는 중입니다.` : ""}</p>
        ) : (
          <div className="tblwrap">
            <table>
              <thead><tr><th>문항</th><th>시작 무렵</th><th>90일 무렵</th><th>차이</th></tr></thead>
              <tbody>
                {PULSE_SHORT.map((t, i) => {
                  const a = pp.pre!.byQ[i], b = pp.post!.byQ[i];
                  return <tr key={t}><td>{t}</td><td>{a?.toFixed(1)}</td><td>{b?.toFixed(1)}</td><td>{a != null && b != null ? `${b - a >= 0 ? "+" : ""}${(b - a).toFixed(1)}` : "-"}</td></tr>;
                })}
                <tr><td><b>3문항 평균</b></td><td><b>{pp.pre.avg?.toFixed(1)}</b></td><td><b>{pp.post.avg?.toFixed(1)}</b></td><td><b>{pp.pre.avg != null && pp.post.avg != null ? `${pp.post.avg - pp.pre.avg >= 0 ? "+" : ""}${(pp.post.avg - pp.pre.avg).toFixed(1)}` : "-"}</b></td></tr>
              </tbody>
            </table>
            <p className="mute" style={{ marginTop: 8 }}>리더 {pp.paired}명 · 팀원 응답 시작 무렵 {pp.preN}명, 90일 무렵 {pp.postN}명{pp.waiting ? ` · 90일 회차 대기 ${pp.waiting}명은 빠짐` : ""}. 비교 집단이 없어 이 차이가 과제 때문이라고 단정할 수 없습니다.</p>
          </div>
        )}
      </div>

      <div className="card" id="coach-feedback">
        <h2 style={{ margin: 0 }}>AI 코칭 답변 도움 비율</h2>
        <p className="mute" style={{ margin: "6px 0 10px" }}>이번 달(한국 시간) 회사 전체 합계. 비율 = 도움이 됐어요 ÷ 평가된 답. 같은 답을 바꾸면 마지막 평가만 셉니다. 대화 내용과 리더별 평가는 보이지 않습니다.</p>
        {fb.cur.hidden ? (
          <p className="note">평가한 리더가 {FEEDBACK_MIN_LEADERS}명 이상이면 보여요. 지금 {fb.cur.leaders}명.</p>
        ) : fb.cur.rate == null ? (
          <><div className="fbbig">–</div><p className="mute">아직 평가된 답이 없어요.</p></>
        ) : (
          <>
            <div className="fbbig">{fb.cur.rate}%<span> 도움이 됐어요</span></div>
            <div className="fbbar" role="img" aria-label={`도움이 됐어요 ${fb.cur.up}건, 아쉬워요 ${fb.cur.down}건`}>
              <i style={{ width: `${fb.cur.rate}%` }} /><b style={{ width: `${100 - fb.cur.rate}%` }} />
            </div>
            <p className="mute" style={{ marginTop: 6 }}>도움이 됐어요 {fb.cur.up}건 · 아쉬워요 {fb.cur.down}건 · 평가한 리더 {fb.cur.leaders}명 / {fb.totalLeaders}명{fb.prev.rate != null ? ` · 지난달 ${fb.prev.rate}%` : ""}</p>
          </>
        )}
      </div>

      <h2>설문 응답률</h2>
      <div className="tblwrap" style={{ marginBottom: 18 }}>
        <table>
          <thead><tr><th>설문</th><th>상태</th><th>팀원 응답</th><th>리더 셀프 체크</th></tr></thead>
          <tbody>
            {r.surveyRows.length === 0 && <tr><td colSpan={4} className="mute">배포한 설문이 아직 없습니다.</td></tr>}
            {r.surveyRows.map((s) => (
              <tr key={s.id}>
                <td><b>{s.title}</b></td>
                <td>{s.status === "LIVE" ? <span className="chip warn">진행 중</span> : <span className="chip gray">마감</span>}</td>
                <td>{pct(s.rated, s.raters)}% <span className="mute">({s.rated} / {s.raters}명)</span></td>
                <td>{pct(s.selfDone, s.targets)}% <span className="mute">({s.selfDone} / {s.targets}명)</span></td>
              </tr>
            ))}
            {r.surveyRows.length > 1 && <tr><td><b>전체</b></td><td /><td>{pct(r.rDone, r.rTotal)}% <span className="mute">({r.rDone} / {r.rTotal}명)</span></td><td /></tr>}
          </tbody>
        </table>
      </div>

      <h2>리더별 진행</h2>
      <p className="mute" style={{ marginBottom: 8 }}>과제 이름과 최근 7일 기록 여부만 보여 줍니다. 성공률과 기록 내용은 리더 본인만 봅니다.</p>
      <div className="tblwrap">
        <table>
          <thead><tr><th>리더</th><th>지금 연습 중인 행동</th><th>최근 7일 기록</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={3} className="mute">아직 등록한 리더가 없습니다.</td></tr>}
            {r.rows.map((l) => (
              <tr key={l.id}>
                <td><b>{l.name}</b></td>
                <td>{l.habit ?? <span className="mute">아직 고르지 않음</span>}</td>
                <td>{!l.habit ? <span className="chip gray">-</span> : l.days > 0 ? <span className="chip ok">기록함</span> : <span className="chip warn">기록 없음</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
