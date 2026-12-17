import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { METHODS } from "@/lib/methods";
import { orgReport } from "@/lib/report";
import { Flash, type SP } from "@/components/Flash";
import { answerInquiry } from "./actions";
import { pulseStatus } from "@/lib/pulse";
import { stageText, kstToday } from "./stage";

const names = (a: string[], n = 3) => a.slice(0, n).join(" · ") + (a.length > n ? ` 외 ${a.length - n}명` : "");

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams;
  const [leaders, live, asks, review, pulse, report] = await Promise.all([
    db.user.findMany({
      where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { name: "asc" },
      select: { id: true, name: true, title: true, passwordHash: true, habits: { where: { active: true }, take: 1, select: { state: true, startedAt: true, newB: true } }, diagnostics: { select: { status: true } } },
    }),
    db.survey.count({ where: { orgId: hr.orgId, status: "LIVE" } }),
    db.inquiry.findMany({ where: { orgId: hr.orgId, answeredAt: null }, include: { leader: true }, orderBy: { createdAt: "asc" } }),
    db.diagnostic.findMany({ where: { orgId: hr.orgId, status: "REVIEW" }, include: { leader: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    pulseStatus(hr.orgId),
    orgReport(hr.orgId),
  ]);
  const pulseDue = pulse.rows.filter((r) => r.due);
  const noHabit = leaders.filter((l) => l.passwordHash && !l.habits[0]);
  const waiting = leaders.filter((l) => !l.passwordHash);
  const days = new Map(report.rows.map((r) => [r.id, r.days]));

  type Todo = { n: number; ttl: string; who: string; href: string; cta: string };
  const todos: Todo[] = [];
  if (review.length) todos.push({ n: review.length, ttl: "결과지 확인", who: names(review.map((d) => `${d.leader.name} ${d.name}`), 2), href: "/hr/import", cta: "확인 시작" });
  if (asks.length) todos.push({ n: asks.length, ttl: "리더 문의 답하기", who: names(asks.map((q) => q.leader.name)), href: "#inquiries", cta: "답하러 가기" });
  if (pulseDue.length) todos.push({ n: pulseDue.length, ttl: "팀 펄스 보낼 차례", who: `${names(pulseDue.map((d) => d.name))} · 마지막 발송 뒤 14일 지남`, href: "/hr/pulse", cta: "보내러 가기" });
  if (noHabit.length) todos.push({ n: noHabit.length, ttl: "행동 과제를 아직 고르지 않은 리더", who: names(noHabit.map((l) => l.name)), href: "/hr/leaders?f=nohabit", cta: "리더 보기" });
  if (waiting.length) todos.push({ n: waiting.length, ttl: "초대를 아직 수락하지 않은 리더", who: names(waiting.map((l) => l.name)), href: "/hr/leaders?f=invite", cta: "리더 보기" });

  return (
    <>
      <div className="head">
        <div><p className="ctx">{kstToday()}</p><h1>대시보드</h1></div>
        <div className="acts">
          <Link className="btn gh" href="/hr/import"><i className="ic s16 i-upload" />결과지 올리기</Link>
          <Link className="btn primary" href="/hr/leaders#add"><i className="ic s16 i-plus" />리더 등록</Link>
        </div>
      </div>
      <Flash {...sp} />

      {leaders.length === 0 ? (
        <section aria-labelledby="first-t" style={{ marginTop: "var(--s-32)" }}>
          <h2 id="first-t" style={{ fontSize: "var(--t-22)", lineHeight: "var(--lh-22)" }}>먼저 리더를 등록해 주세요</h2>
          <p className="sub" style={{ margin: "var(--s-8) 0 var(--s-24)" }}>이름과 이메일을 넣으면 초대 메일이 나갑니다.</p>
          <Link className="btn primary lg" href="/hr/leaders#add">리더 등록하기</Link>
        </section>
      ) : (
        <div className="top" style={{ marginTop: "var(--s-32)" }}>
          <section aria-labelledby="todo-t">
            <div className="sh2"><h2 id="todo-t">오늘 할 일</h2><span className="sub">{todos.length}건</span></div>
            <div className="todo">
              {todos.length === 0 && <div className="td empty">지금 처리할 일이 없습니다.</div>}
              {todos.map((t, i) => (
                <div key={t.ttl} className={`td${i === 0 ? " first" : ""}`}>
                  <span className="n">{t.n}</span>
                  <div className="what"><span className="ttl">{t.ttl}</span><span className="who">{t.who}</span></div>
                  <Link className={i === 0 ? "btn primary" : "btn gh"} href={t.href}>{t.cta}</Link>
                </div>
              ))}
            </div>
          </section>
          <aside className="prog" aria-labelledby="pg-t">
            <div className="sh2"><h2 id="pg-t">과정 현황</h2><span className="sub">리더 {report.total}명</span></div>
            <div className="rows" style={{ marginTop: "calc(var(--s-16) * -1)" }}>
              <div className="row2"><span>초대 수락</span><span className="big2">{report.accepted}<small>/ {report.total}명</small></span></div>
              <div className="row2"><span>행동 과제 진행</span><span className="big2">{report.started}<small>/ {report.total}명</small></span></div>
              <div className="row2"><span>최근 7일 기록</span><span className="big2">{report.recording}<small>/ {report.started}명</small></span></div>
              <div className="row2"><span>진행 중 설문</span><span className="big2">{live}<small>건</small></span></div>
              <div className="row2"><span>최근 4주 성공률</span>{report.rate4 != null ? <span className="big2 data">{report.rate4}<small>%</small></span> : <span className="small sub">응답 3명 미만</span>}</div>
            </div>
            <Link className="link" href="/hr/report">성과 리포트 보기</Link>
          </aside>
        </div>
      )}

      {asks.length > 0 && (
        <section className="sec" id="inquiries" aria-labelledby="inq-t">
          <div className="sh2"><h2 id="inq-t">리더 문의</h2><span className="sub">{asks.length}건</span></div>
          {asks.map((q) => (
            <form key={q.id} action={answerInquiry} className="inq">
              <input type="hidden" name="id" value={q.id} />
              <p className="who">{q.leader.name}</p>
              <p>{q.text}</p>
              <textarea name="answer" rows={3} placeholder="답을 적으면 리더 앱 홈에 보이고 메일로 알려 드립니다." aria-label="답" style={{ marginTop: "var(--s-12)" }} />
              <button className="btn sm" style={{ marginTop: "var(--s-8)" }}>답 보내기</button>
            </form>
          ))}
        </section>
      )}

      {leaders.length > 0 && (
        <section className="sec" aria-labelledby="ld-t">
          <div className="sh"><div className="l"><h2 id="ld-t">리더 진행</h2></div><Link className="link" href="/hr/leaders">리더 전체 보기</Link></div>
          <table className="t">
            <thead><tr><th>리더</th><th>진단</th><th>성장 계획</th><th>지금 연습 중인 행동</th><th className="r">최근 7일 기록</th></tr></thead>
            <tbody>
              {leaders.map((l) => {
                const h = l.habits[0], ok = l.diagnostics.filter((d) => d.status === "CONFIRMED").length, rv = l.diagnostics.length - ok;
                const d = days.get(l.id) ?? 0;
                return (
                  <tr key={l.id}>
                    <td className="nm"><Link href={`/hr/leaders/${l.id}`}>{l.name}</Link><div className="small sub" style={{ fontWeight: 400 }}>{l.title}</div></td>
                    <td>{ok + rv === 0 ? <span className="dim">없음</span> : <><span className="num">확정 {ok}</span>{rv > 0 && <> · <span className="st warn">확인 전 {rv}</span></>}</>}</td>
                    <td>{!l.passwordHash ? <span className="st hollow">초대 수락 대기</span> : h ? <span className="st ink">{stageText(h)}</span> : <span className="dim">과제 고르는 중</span>}</td>
                    <td>{h ? h.newB : <span className="dim">–</span>}</td>
                    <td className="r">{h ? (d > 0 ? `${d}일` : <span className="dim">기록 없음</span>) : <span className="dim">–</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="fine" style={{ marginTop: "var(--s-12)" }}>리더별로는 단계와 기록 여부만 보입니다. 성공률과 기록 내용은 리더 본인만 봅니다.</p>
        </section>
      )}

      <section className="sec" aria-labelledby="start-t">
        <div className="sh2"><h2 id="start-t">진단을 시작하는 방법</h2><span className="sub">함께 쓸 수 있습니다</span></div>
        <div className="todo">
          {METHODS.map((m) => (
            <div key={m.href} className="td" style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
              <div className="what"><span className="ttl">{m.b}</span><span className="who">{m.when}</span></div>
              <Link className="btn gh" href={m.href}>시작하기</Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
