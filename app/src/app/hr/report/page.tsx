import { requireHR } from "@/lib/auth";
import { orgReport, pct, MIN_GROUP, type Week } from "@/lib/report";
import { orgPulsePrePost, PULSE_SHORT } from "@/lib/pulse";
import { orgFeedbackSummary, FEEDBACK_MIN_LEADERS } from "@/lib/chat-feedback";

// 주간 성공률: 페트롤 선 하나. 값 없는 주는 선을 끊고, 가린 주는 빗금, 진행 중인 마지막 주는 점선과 빈 점.
function Trend({ weeks }: { weeks: Week[] }) {
  const W = 720, H = 280, top = 28, bottom = 52, left = 44, right = 16;
  const bw = (W - left - right) / weeks.length;
  const y = (r: number) => top + (H - top - bottom) * (1 - r / 100);
  const cx = (i: number) => left + i * bw + bw / 2;
  const last = weeks.length - 1;
  const segs: { i: number; w: Week }[][] = [];
  weeks.forEach((w, i) => {
    if (w.rate == null) { segs.push([]); return; }
    if (!segs.length) segs.push([]);
    segs[segs.length - 1].push({ i, w });
  });
  const path = (pts: { i: number; w: Week }[]) => pts.map((p, k) => `${k ? "L" : "M"}${cx(p.i)},${y(p.w.rate!)}`).join(" ");
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="주간 성공률 추이" style={{ display: "block" }}>
      <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" className="hb" /><line x1="0" y1="0" x2="0" y2="6" className="hl" strokeWidth="2" /></pattern></defs>
      {[0, 50, 100].map((g) => (
        <g key={g}><line x1={left} x2={W - right} y1={y(g)} y2={y(g)} className={g === 0 ? "ax0" : "gl"} /><text x={left - 8} y={y(g) + 4} textAnchor="end" className="tx">{g}%</text></g>
      ))}
      {weeks.map((w, i) => w.hidden && (
        <g key={`h${w.start}`}><rect x={cx(i) - bw / 2 + 4} y={y(100)} width={bw - 8} height={y(0) - y(100)} fill="url(#hatch)" /><text x={cx(i)} y={y(50) + 4} textAnchor="middle" className="tx dk">가림</text></g>
      ))}
      {segs.filter((s) => s.length > 1).map((s, k) => {
        const closed = s.filter((p) => p.i !== last);
        return (
          <g key={k}>
            {closed.length > 1 && <path d={path(closed)} className="ln" />}
            {s.length > closed.length && closed.length > 0 && <path d={path([closed[closed.length - 1], s[s.length - 1]])} className="ln dash" />}
          </g>
        );
      })}
      {weeks.map((w, i) => w.rate != null && (
        <g key={w.start}>
          <circle cx={cx(i)} cy={y(w.rate)} r="4" className={i === last ? "pt hollow" : "pt"}><title>{`${w.label} 주 · 성공률 ${w.rate}% · 기록한 리더 ${w.leaders}명`}</title></circle>
          <text x={cx(i)} y={y(w.rate) - 10} textAnchor="middle" className="tx val">{w.rate}%</text>
        </g>
      ))}
      {weeks.map((w, i) => (
        <g key={`x${w.start}`}>
          <text x={cx(i)} y={H - bottom + 18} textAnchor="middle" className="tx">{w.label}</text>
          <text x={cx(i)} y={H - bottom + 34} textAnchor="middle" className="tx dk">{w.leaders > 0 ? `${w.leaders}명` : "–"}</text>
        </g>
      ))}
    </svg>
  );
}

const sign = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}`;

export default async function Report() {
  const hr = await requireHR();
  const [r, pp, fb] = await Promise.all([orgReport(hr.orgId), orgPulsePrePost(hr.orgId, MIN_GROUP), orgFeedbackSummary(hr.orgId)]);
  const shown = r.weeks.filter((w) => w.rate != null).length;
  const hiddenN = r.weeks.filter((w) => w.hidden).length;
  // 결론 한 줄: 끝난 주 중 가장 최근 값과, 값이 있는 주가 이어서 올랐으면 그 횟수
  const done = r.weeks.slice(0, -1);
  let lastI = -1; done.forEach((w, i) => { if (w.rate != null) lastI = i; });
  let up = 0;
  for (let i = lastI; i > 0 && done[i].rate != null && done[i - 1].rate != null && done[i].rate! > done[i - 1].rate!; i--) up++;
  const kpi = (k: string, a: number, b: number, extra?: string) => (
    <div className="kpi"><div className="k">{k}</div><div className="v">{a}<small> / {b}명</small></div><div className="d">{b ? `${pct(a, b)}%` : "–"}{extra}</div>
      <div className="meter"><i style={{ width: `${b ? pct(a, b) : 0}%` }} /></div></div>
  );
  return (
    <>
      <div className="head">
        <div><p className="ctx">회사 전체 합계 · 리더 {r.total}명</p><h1>성과 리포트</h1></div>
      </div>
      <p className="policy" style={{ marginBottom: "var(--s-24)" }}><b>육성 전용:</b> 이 리포트는 프로그램 운영을 돕기 위한 것입니다. 리더 평가·보상·승진 판단에 쓰지 않습니다. 기록 메모, 코칭 대화, 팀원 개별 응답은 나오지 않습니다.</p>

      <h2 className="sr">참여율</h2>
      <div className="kpis">
        {kpi("초대 수락", r.accepted, r.total)}
        {kpi("이용 안내 동의", r.consented, r.total)}
        {kpi("행동 과제 시작", r.started, r.total)}
        {kpi("최근 7일 기록", r.recording, r.started)}
      </div>

      <div className="rep2 sec">
        <section id="trend" aria-labelledby="tr-t">
          <div className="sh2"><h2 id="tr-t">주간 성공률</h2>
            <details className="how"><summary className="lnk">계산 방법</summary>
              <p className="fine">최근 12주, 월요일 시작. 성공률 = 했어요 ÷ (했어요 + 못 했어요). &quot;상황 없었어요&quot;는 빼고 셉니다. 한 주에 기록한 리더가 {MIN_GROUP}명 미만이면 개인이 드러날 수 있어 그 주는 가립니다.</p></details>
          </div>
          {shown === 0 ? (
            <p className="nodata"><span className="dash">–</span><span>{hiddenN > 0 ? `기록한 리더가 ${MIN_GROUP}명 이상인 주가 아직 없어 성공률을 가렸습니다. 리더 ${MIN_GROUP}명 이상이 기록하면 열립니다.` : "아직 기록이 없습니다. 리더가 성장 계획에서 행동을 고르고 기록하면 여기에 쌓입니다."}</span></p>
          ) : (
            <>
              <p className="concl">
                {lastI >= 0 ? <>{up >= 2 ? `${up}주 연속 올랐어요. ` : ""}지난 기록 주 <span className="data">{done[lastI].rate}%</span>, 기록한 리더 {done[lastI].leaders}명.</> : "아직 끝난 주의 성공률이 없습니다."}
                {r.rate4 != null && <> 최근 4주 합산 {r.rate4}% (리더 {r.leaders4}명).</>}
              </p>
              <p className="legend"><span><i />했어요 ÷ 판정한 날</span><span><i className="dash" />이번 주(진행 중) · 아래 숫자는 기록한 리더 수</span><span><i className="hatch" />가림 · 기록한 리더 {MIN_GROUP}명 미만</span></p>
              <Trend weeks={r.weeks} />
              {r.rate4 == null && <p className="fine" style={{ marginTop: "var(--s-8)" }}>최근 4주 합산은 리더 {MIN_GROUP}명 미만이라 가렸습니다.</p>}
            </>
          )}
        </section>

        <section id="coach-feedback" aria-labelledby="fb-t">
          <div className="sh2"><h2 id="fb-t">AI 답변 도움 비율</h2>
            <details className="how"><summary className="lnk">계산 방법</summary>
              <p className="fine">이번 달(한국 시간) 회사 전체 합계. 비율 = 도움이 됐어요 ÷ 평가된 답. 같은 답을 바꾸면 마지막 평가만 셉니다. 대화 내용과 리더별 평가는 보이지 않습니다.</p></details>
          </div>
          {fb.cur.hidden ? (
            <p className="nodata"><i className="ic s16 i-lock" /><span>평가한 리더가 {FEEDBACK_MIN_LEADERS}명 이상이면 보여요. 지금 {fb.cur.leaders}명.</span></p>
          ) : fb.cur.rate == null ? (
            <><div className="fbbig">–</div><p className="sub">아직 평가된 답이 없어요.</p></>
          ) : (
            <>
              <div className="fbbig">{fb.cur.rate}%<span> 도움이 됐어요</span></div>
              <p className="fine" style={{ marginTop: "var(--s-4)" }}>평가 {fb.cur.up + fb.cur.down}건 · 평가한 리더 {fb.cur.leaders}명 / {fb.totalLeaders}명{fb.prev.rate != null ? ` · 지난달 ${fb.prev.rate}%` : ""}</p>
              <div className="fbbar" role="img" aria-label={`도움이 됐어요 ${fb.cur.up}건, 아쉬워요 ${fb.cur.down}건`}>
                <i style={{ width: `${fb.cur.rate}%` }} /><b style={{ width: `${100 - fb.cur.rate}%` }} />
              </div>
              <p className="legend" style={{ justifyContent: "space-between", marginTop: "var(--s-8)" }}><span>도움이 됐어요 {fb.cur.up}건</span><span>아쉬워요 {fb.cur.down}건</span></p>
            </>
          )}
        </section>
      </div>

      <section className="sec" aria-labelledby="pp-t">
        <div className="sh"><div className="l"><h2 id="pp-t">90일 전후 팀 펄스</h2><span className="aside">시작 무렵과 90일 무렵 비교</span></div>
          <details className="how"><summary className="lnk">계산 방법</summary>
            <p className="fine" style={{ maxWidth: 480 }}>행동 과제를 시작할 무렵 회차(시작 전후 14일)와 90일 무렵 회차(76~104일)를 리더별로 짝지어 회사 전체로 합칩니다. 1~5점 평균. 두 회차 모두 팀원 {pp.min}명 이상 답한 리더만 셉니다.</p></details>
        </div>
        {pp.hidden || !pp.pre || !pp.post ? (
          <p className="nodata"><span className="dash">–</span><span>{pp.paired + pp.waiting === 0 ? "팀 펄스가 쌓이면 열립니다. " : ""}{pp.paired > 0 ? `비교할 수 있는 리더가 ${pp.paired}명이라 개인이 드러날 수 있어 가렸습니다. ` : ""}리더 {pp.minLeaders}명 이상이 시작 무렵과 90일 무렵 회차를 모두 채우면 열립니다.{pp.waiting > 0 ? ` 지금 시작 무렵 회차만 있는 리더 ${pp.waiting}명은 90일 무렵 회차를 기다리는 중입니다.` : ""}</span></p>
        ) : (
          <>
            <table className="t">
              <thead><tr><th>문항</th><th className="r">시작 무렵</th><th className="r">90일 무렵</th><th className="r">차이</th></tr></thead>
              <tbody>
                {PULSE_SHORT.map((t, i) => {
                  const a = pp.pre!.byQ[i], b = pp.post!.byQ[i];
                  return <tr key={t}><td>{t}</td><td className="r">{a?.toFixed(1)}</td><td className="r">{b?.toFixed(1)}</td><td className="r">{a != null && b != null ? sign(b - a) : "–"}</td></tr>;
                })}
                <tr><td className="nm">3문항 평균 <span className="fine" style={{ fontWeight: 400 }}>(1~5점)</span></td><td className="r strong">{pp.pre.avg?.toFixed(1)}</td><td className="r strong">{pp.post.avg?.toFixed(1)}</td><td className="r strong">{pp.pre.avg != null && pp.post.avg != null ? sign(pp.post.avg - pp.pre.avg) : "–"}</td></tr>
              </tbody>
            </table>
            <p className="fine" style={{ marginTop: "var(--s-12)" }}>리더 {pp.paired}명 · 팀원 응답 시작 무렵 {pp.preN}명, 90일 무렵 {pp.postN}명{pp.waiting ? ` · 90일 회차 대기 ${pp.waiting}명은 빠짐` : ""}. 비교 집단이 없어 이 차이가 과제 때문이라고 단정할 수 없습니다.</p>
          </>
        )}
      </section>

      <section className="sec" aria-labelledby="sv-t">
        <div className="sh"><div className="l"><h2 id="sv-t">설문 응답률</h2></div></div>
        <table className="t">
          <thead><tr><th>설문</th><th>상태</th><th>팀원 응답</th><th>리더 셀프 체크</th></tr></thead>
          <tbody>
            {r.surveyRows.length === 0 && <tr><td colSpan={4} className="dim">배포한 설문이 아직 없습니다.</td></tr>}
            {r.surveyRows.map((s) => (
              <tr key={s.id}>
                <td className="nm">{s.title}</td>
                <td>{s.status === "LIVE" ? <span className="st ink">진행 중</span> : <span className="st">마감</span>}</td>
                <td>{pct(s.rated, s.raters)}% <span className="dim">({s.rated} / {s.raters}명)</span></td>
                <td>{pct(s.selfDone, s.targets)}% <span className="dim">({s.selfDone} / {s.targets}명)</span></td>
              </tr>
            ))}
            {r.surveyRows.length > 1 && <tr><td className="nm">전체</td><td /><td>{pct(r.rDone, r.rTotal)}% <span className="dim">({r.rDone} / {r.rTotal}명)</span></td><td /></tr>}
          </tbody>
        </table>
      </section>

      <section className="sec" aria-labelledby="lp-t">
        <div className="sh"><div className="l"><h2 id="lp-t">리더별 진행</h2><span className="aside">과제 이름과 기록 여부만 보입니다</span></div></div>
        <table className="t">
          <thead><tr><th>리더</th><th>지금 연습 중인 행동</th><th className="r">최근 7일 기록</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={3} className="dim">아직 등록한 리더가 없습니다.</td></tr>}
            {r.rows.map((l) => (
              <tr key={l.id}>
                <td className="nm">{l.name}</td>
                <td>{l.habit ?? <span className="dim">아직 고르지 않음</span>}</td>
                <td className="r">{!l.habit ? <span className="dim">–</span> : l.days > 0 ? <span className="st ink">기록함</span> : <span className="st hollow">기록 없음</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
