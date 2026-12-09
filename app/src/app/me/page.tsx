import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { confirmedDiags } from "@/lib/diagnostics";
import { Flash, type SP } from "@/components/Flash";
import { askHR, logHabit } from "./actions";
import { leaderPulse, leaderPulseNotice, PULSE_QUESTIONS, PULSE_SHORT } from "@/lib/pulse";
import { LogButtons, LOG_LABEL } from "@/components/LogButtons";
import { dayStatus, planDay } from "@/lib/growth-rules";

export default async function MeHome({ searchParams }: { searchParams: SP }) {
  const u = await requireLeader(); const sp = await searchParams;
  const [todo, ds, habit, asks, pulse, notice] = await Promise.all([
    db.surveyTarget.findMany({ where: { leaderId: u.id, selfDoneAt: null, survey: { status: "LIVE" } }, include: { survey: { include: { _count: { select: { questions: true } } } } } }),
    confirmedDiags(u.id),
    db.habit.findFirst({ where: { orgId: u.orgId, leaderId: u.id, active: true }, include: { logs: { orderBy: { day: "desc" }, take: 1 } } }),
    db.inquiry.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 3 }),
    leaderPulse(u.orgId, u.id),
    leaderPulseNotice(u.orgId, u.id),
  ]);
  const day = habit ? planDay(habit.startedAt, Date.now(), habit.state === "LEGACY") : 0; // 임시(새 화면 전): 한국 날짜 기준
  const todayLog = habit?.logs[0]?.day === day ? dayStatus(habit.logs[0]) : null;
  const shown = pulse.rounds.filter((r) => r.open);
  const lastR = shown[shown.length - 1];
  const md = (d: Date) => { const k = new Date(d.getTime() + 9 * 36e5); return `${k.getUTCMonth() + 1}/${k.getUTCDate()}`; };
  const dev = ds.find((d) => d.devAreas.length);
  return (
    <>
      <h1>{u.name}님, 안녕하세요</h1>
      <p className="sub" style={{ marginBottom: 14 }}>{u.title}</p>
      <Flash {...sp} />
      {habit && (
        <form action={logHabit} className="card" id="today" style={{ border: "1.5px solid var(--g)" }}>
          <input type="hidden" name="id" value={habit.id} />
          <div className="row"><span className="chip">오늘의 행동</span><span className="sub" style={{ fontSize: 13 }}>{Math.min(day, 90)}일째 / 90일</span></div>
          <h3 style={{ margin: "8px 0 4px" }}>{habit.newB}</h3>
          <p className="sub" style={{ fontSize: 13, marginBottom: 10 }}>{todayLog ? <>오늘 기록: <b>{LOG_LABEL[todayLog]}</b> · 바꾸려면 다시 누르세요.</> : "오늘은 어땠나요? 한 번만 누르면 기록됩니다."}</p>
          <LogButtons today={todayLog} />
        </form>
      )}
      {todo.map((t) => (
        <Link key={t.id} href={`/me/survey/${t.id}`} className="card" style={{ display: "block", textDecoration: "none", color: "inherit", border: "1.5px solid var(--g)" }}>
          <span className="chip">응답 요청 · HR</span>
          <h3 style={{ marginTop: 8 }}>{t.survey.title}</h3>
          <p className="mute">셀프 체크 {t.survey._count.questions}문항 · 약 3분. 팀원에게도 같은 문항이 갔어요.</p>
          <span className="btn full" style={{ marginTop: 10 }}>지금 응답하기</span>
        </Link>
      ))}
      <div className="card">
        <div className="row"><h3 style={{ margin: 0 }}>받은 진단 {ds.length}개</h3><span className="mute">육성 전용</span></div>
        {ds.length === 0 ? <p className="sub" style={{ marginTop: 8 }}>아직 HR이 확인한 진단이 없어요. 진단 결과가 올라오거나 설문이 마감되면 여기에 나타납니다.</p> : (
          <>
            <div className="stack" style={{ marginTop: 8 }}>
              {ds.map((d) => <Link key={d.id} href="/me/profile" className="row" style={{ textDecoration: "none", color: "inherit" }}><b>{d.name}</b><span className="mute">{d.takenOn}</span></Link>)}
            </div>
            {ds.length > 1 && <p className="mute" style={{ marginTop: 8 }}>진단 {ds.length}개를 함께 보고 코칭합니다.</p>}
          </>
        )}
        <details style={{ marginTop: 10 }}>
          <summary className="mute" style={{ cursor: "pointer" }}>진단에 대해 HR에 묻기</summary>
          <form action={askHR} style={{ marginTop: 8 }}>
            <textarea name="text" rows={3} required placeholder="예: 작년에 받은 진단이 안 보여요." aria-label="문의 내용" />
            <button className="btn gh sm" style={{ marginTop: 8 }}>HR에 보내기</button>
          </form>
        </details>
        {asks.map((q) => (
          <div key={q.id} className="quote" style={{ marginTop: 8 }}>
            <span className="mute">내 문의</span> {q.text}<br />
            {q.answer ? <><b>HR 답</b> {q.answer}</> : <span className="mute">HR 답을 기다리는 중</span>}
          </div>
        ))}
      </div>
      {dev && (
        <div className="card" style={{ border: "1.5px solid #CFE5DD" }}>
          <span className="chip">이번 주 코칭 포인트</span>
          <p style={{ marginTop: 8 }}>{dev.name}에서 개발 영역으로 나온 &quot;{dev.devAreas[0]}&quot;. {habit ? <>지금 하고 있는 &quot;{habit.newB}&quot;를 이번 주에도 이어가 보세요.</> : <>성장 계획에서 이와 관련된 행동 하나를 골라 90일 동안 바꿔 보세요.</>}</p>
          <Link href="/me/grow" className="btn gh sm" style={{ marginTop: 10 }}>성장 계획 보기</Link>
        </div>
      )}
      {(notice || pulse.rounds.length > 0) && (
        <div className="card" id="pulse">
          <div className="row"><h3 style={{ margin: 0 }}>내 팀 펄스</h3>{notice?.on ? <span className="chip">진행 중</span> : <span className="chip gray">멈춤</span>}</div>
          {notice && (
            <div className="status" style={{ marginTop: 8 }} id="pulse-notice">
              {notice.on ? <span>{notice.everyDays}일마다 팀원 {notice.teamSize}명에게 3문항이 갑니다.</span> : <span>HR이 팀 펄스를 멈췄습니다. 지난 결과는 남아 있어요.</span>}
              {notice.last && <span>{notice.last.no}회차 {md(notice.last.sentAt)} 보냄</span>}
              {notice.nextAt && <span>다음 회차 {notice.nextAt.getTime() <= Date.now() + 60e3 ? "곧" : `${md(notice.nextAt)} 예정`}</span>}
            </div>
          )}
          <p className="sub" style={{ marginTop: 6, fontSize: 13 }}>팀원이 느끼는 변화를 1~5점으로 합친 평균입니다. 회차가 끝나고 팀원 {pulse.min}명 이상 답해야 열리고, 누가 어떻게 답했는지는 보이지 않아요.</p>
          {shown.length === 0 ? (
            <p className="note" style={{ marginTop: 8 }}>아직 열린 회차가 없어요. 회차가 끝나고 팀원 {pulse.min}명 이상이 답하면 열립니다.</p>
          ) : (
            <>
              {shown.map((r) => (
                <div key={r.id} className="bar"><span>{r.no}회차 <span className="mute">{md(r.sentAt)}</span></span><span className="t"><span className={`f${(r.avg ?? 0) < 3 ? " lo" : ""}`} style={{ width: `${((r.avg ?? 0) / 5) * 100}%` }} /></span><b>{r.avg?.toFixed(1)}</b></div>
              ))}
              <p className="mute" style={{ marginTop: 8 }}>최근 열린 회차({lastR.no}회차) 문항별: {PULSE_SHORT.map((t, i) => `${t} ${lastR.byQ?.[i]?.toFixed(1)}`).join(" · ")}</p>
              <details style={{ marginTop: 6 }}><summary className="mute" style={{ cursor: "pointer" }}>팀원이 받는 문항</summary><ol style={{ paddingLeft: 18, marginTop: 6 }} className="mute">{PULSE_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol></details>
            </>
          )}
          {pulse.rounds.length > shown.length && <p className="mute" style={{ marginTop: 6 }}>가린 회차 {pulse.rounds.length - shown.length}개: 진행 중이거나 응답이 {pulse.min}명 미만입니다.</p>}
          <p className="mute" style={{ marginTop: 6 }}>육성 전용 · 평가에 쓰지 않습니다.</p>
        </div>
      )}
      <Link href="/me/coach" className="card" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
        <b>지금 고민되는 상황이 있나요?</b><br /><span className="mute">받은 진단을 바탕으로 AI 코치가 답해 드려요</span>
      </Link>
    </>
  );
}
