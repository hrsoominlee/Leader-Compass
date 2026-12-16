import { leaderDiagnostics } from "@/lib/diag-scores";
import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { confirmedDiags } from "@/lib/diagnostics";
import { Flash, type SP } from "@/components/Flash";
import { askHR } from "./actions";
import { leaderPulse, leaderPulseNotice, PULSE_QUESTIONS, PULSE_SHORT } from "@/lib/pulse";
import { Top, initialOf, kstToday } from "@/components/lc/Top";
import { HomeToday } from "@/components/lc/HomeToday";
import { loadGrow, loadCheck } from "@/lib/grow-screen";
import { pastPlans } from "@/lib/growth";
import { md } from "@/lib/grow-ui";

export default async function MeHome({ searchParams }: { searchParams: SP }) {
  const u = await requireLeader(); const sp = await searchParams;
  const who = { id: u.id, orgId: u.orgId, name: u.name };
  const [todo, ds, g, check, past, asks, pulse, notice] = await Promise.all([
    db.surveyTarget.findMany({ where: { leaderId: u.id, selfDoneAt: null, survey: { status: "LIVE" } }, include: { survey: { include: { _count: { select: { questions: true } } } } } }),
    confirmedDiags(u.id),
    loadGrow(who),
    loadCheck(who),
    pastPlans(who),
    db.inquiry.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 3 }),
    leaderPulse(u.orgId, u.id),
    leaderPulseNotice(u.orgId, u.id),
  ]);
  const shown = pulse.rounds.filter((r) => r.open);
  // 내 진단 화면과 같은 기준(확정된 진단, 새 방식으로 바뀐 이전 요약은 빼고)으로 센다.
  const shownDiags = await leaderDiagnostics(u.orgId, u.id);
  const lastR = shown[shown.length - 1];
  const dev = ds.find((d) => d.devAreas.length);
  const lastPast = past[0];
  return (
    <>
      <Top date={kstToday()} initial={initialOf(u.name)} />
      <main>
        <Flash {...sp} />
        {todo.map((t) => (
          <Link key={t.id} href={`/me/survey/${t.id}`} className="opt" style={{ marginTop: "var(--s-8)", borderLeft: "4px solid var(--b-700)" }}>
            <span className="t16 strong">응답 요청 · {t.survey.title}</span>
            <span className="t14 sub">셀프 체크 {t.survey._count.questions}문항 · 약 3분. 팀원에게도 같은 문항이 갔어요.</span><span className="t14 strong" style={{ color: "var(--b-700)" }}>지금 응답하기</span><i className="chev" />
          </Link>
        ))}
        <HomeToday g={g} check={check ? { checkId: check.checkId, round: check.round, newB: check.newB, endedLabel: check.endedAt ? md(check.endedAt.getTime()) : "", busy: check.busy } : null} last={lastPast ? { newB: lastPast.newB, text: `${md(lastPast.startedAt.getTime())} ~ ${lastPast.endedAt ? md(lastPast.endedAt.getTime()) : ""} · ${lastPast.endKind === "GOAL" ? "목표 도달로 마침" : lastPast.endKind === "STOP" ? "여기서 마침" : "다른 행동으로 바꿈"}${lastPast.nextCheck ? ` · 다음 확인 ${lastPast.nextCheck}` : ""}` } : null} />

        <section className="block list" aria-label="더 보기">
          {dev && (
            <Link className="list-row" href="/me/profile">
              <span className="t12 sub">이번 주 코칭 포인트</span>
              <span className="t16 strong">{dev.name} · 개발 영역 &quot;{dev.devAreas[0]}&quot;</span>
              <span className="t14 sub">{g ? <>지금 하고 있는 &quot;{g.h.newB}&quot;를 이어 가 보세요.</> : "성장 계획에서 관련 행동 하나를 골라 바꿔 보세요."}</span><i className="chev" />
            </Link>
          )}
          <Link className="list-row" href="/me/profile"><span className="t16 strong">받은 진단 {shownDiags.length}개</span><span className="t14 sub">{shownDiags.length ? shownDiags.map((d) => d.name).slice(0, 3).join(" · ") : "아직 HR이 확인한 진단이 없어요"}</span><i className="chev" /></Link>
          <Link className="list-row" href="/me/coach"><span className="t16 strong">AI 코치에게 묻기</span><span className="t14 sub">지금 고민되는 상황을 받은 진단을 바탕으로 같이 풀어 봐요</span><i className="chev" /></Link>
        </section>

        <section className="block" aria-labelledby="inq">
          <details className="fold">
            <summary className="t14 link">진단에 대해 HR에 묻기</summary>
            <form action={askHR} style={{ display: "grid", gap: "var(--s-8)", marginTop: "var(--s-8)" }}>
              <textarea className="inp" name="text" rows={3} required placeholder="예: 작년에 받은 진단이 안 보여요." aria-label="문의 내용" />
              <button className="btn">HR에 보내기</button>
            </form>
          </details>
          {asks.length > 0 && <h2 id="inq" className="t14 strong">내 문의</h2>}
          {asks.map((q) => (
            <div key={q.id} className="t14" style={{ display: "grid", gap: "var(--s-4)" }}>
              <span className="sub">{q.text}</span>
              {q.answer ? <span><span className="strong">HR 답</span> {q.answer}</span> : <span className="mute">HR 답을 기다리는 중</span>}
            </div>
          ))}
        </section>

        {(notice || pulse.rounds.length > 0) && (
          <section className="block" id="pulse" aria-labelledby="pl">
            <div className="row-between"><h2 id="pl" className="t18">내 팀 펄스</h2><span className="badge">{notice?.on ? "진행 중" : "멈춤"}</span></div>
            {notice && (
              <div id="pulse-notice" className="t14 sub" style={{ display: "grid", gap: "var(--s-4)" }}>
                {notice.on ? <span>{notice.everyDays}일마다 팀원 {notice.teamSize}명에게 3문항이 갑니다.</span> : <span>HR이 팀 펄스를 멈췄습니다. 지난 결과는 남아 있어요.</span>}
                {notice.last && <span>{notice.last.no}회차 {md(notice.last.sentAt.getTime())} 보냄</span>}
                {notice.nextAt && <span>다음 회차 {notice.nextAt.getTime() <= Date.now() + 60e3 ? "곧" : `${md(notice.nextAt.getTime())} 예정`}</span>}
              </div>
            )}
            {shown.length === 0 ? (
              <p className="t14 sub">아직 열린 회차가 없어요. 회차가 끝나고 팀원 {pulse.min}명 이상이 답하면 열립니다.</p>
            ) : (
              <>
                <div className="lv">
                  {shown.map((r) => (
                    <div key={r.id} className="lv-row" style={{ gridTemplateColumns: "64px 1fr auto" }}>
                      <span className="t14 strong">{r.no}회차</span>
                      <span className="kbar" role="img" aria-label={`${r.avg?.toFixed(1)} / 5점`}><span className="fill" style={{ width: `${((r.avg ?? 0) / 5) * 100}%` }} /></span>
                      <span className="t16 num data strong">{r.avg?.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
                <p className="t12 sub">팀원이 느끼는 변화(1~5점 평균). 최근 열린 {lastR.no}회차 문항별: {PULSE_SHORT.map((t, i) => `${t} ${lastR.byQ?.[i]?.toFixed(1)}`).join(" · ")}</p>
                <details className="fold"><summary className="t12 link">팀원이 받는 문항</summary><ol className="t12 sub" style={{ paddingLeft: "var(--s-16)" }}>{PULSE_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol></details>
              </>
            )}
            {pulse.rounds.length > shown.length && <p className="t12 sub">가린 회차 {pulse.rounds.length - shown.length}개: 진행 중이거나 응답이 {pulse.min}명 미만입니다.</p>}
            <p className="t12 sub">누가 어떻게 답했는지는 보이지 않아요. 육성 전용 · 평가에 쓰지 않습니다.</p>
          </section>
        )}
      </main>
    </>
  );
}
