import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIMS, dimLabel } from "@/lib/dims";
import { appUrl } from "@/lib/mail";
import { Flash, type SP } from "@/components/Flash";
import { SourceChip } from "@/components/SourceChip";
import { closeSurvey, deleteSurvey, launchSurvey, remindSurvey, saveQuestions, saveTargets } from "../../actions";

const DimSelect = ({ name, value }: { name: string; value: string }) => (
  <select name={name} defaultValue={value}>{[...Object.entries(DIMS), ["cmt", "주관식"]].map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
);

export default async function SurveyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  const sv = await db.survey.findFirst({
    where: { id, orgId: hr.orgId },
    include: { questions: { orderBy: { order: "asc" } }, targets: { include: { leader: true, raters: true }, orderBy: [{ leader: { name: "asc" } }, { id: "asc" }] } },
  });
  if (!sv) notFound();
  const leaders = await db.user.findMany({ where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { name: "asc" } });
  const draft = sv.status === "DRAFT", min = hr.org.minRaters;
  return (
    <>
      <div className="row" style={{ justifyContent: "flex-start" }}><SourceChip s={sv.source} /><span className="chip gray">{draft ? "준비 중" : sv.status === "LIVE" ? "진행 중" : "마감"}</span></div>
      <h1 style={{ marginTop: 6 }}>{sv.title}</h1>
      <p className="sub">{draft ? "문항을 확인하고, 받는 리더와 팀원을 정한 뒤 배포하세요." : sv.status === "LIVE" ? `팀원 응답이 ${min}명 이상 모인 리더만 결과가 열립니다.` : "마감된 설문입니다."}</p>
      <Flash {...sp} />

      <form className="card" action={saveQuestions}>
        <input type="hidden" name="id" value={sv.id} />
        <h2>문항 {sv.questions.length}개</h2>
        {draft && <><label htmlFor="title">설문 이름</label><input id="title" name="title" type="text" defaultValue={sv.title} /></>}
        <div className="tblwrap" style={{ marginTop: 12 }}>
          <table className="t">
            <thead><tr><th>#</th><th>문항</th><th style={{ width: 150 }}>영역</th>{draft && <th>삭제</th>}</tr></thead>
            <tbody>
              {sv.questions.map((q, i) => (
                <tr key={q.id}>
                  <td>{i + 1}</td>
                  <td>{draft ? <input type="text" name={`q:${q.id}`} defaultValue={q.text} /> : q.text}</td>
                  <td>{draft ? <DimSelect name={`dim:${q.id}`} value={q.dim} /> : dimLabel(q.dim)}</td>
                  {draft && <td><input type="checkbox" name={`del:${q.id}`} aria-label="삭제" /></td>}
                </tr>
              ))}
              {draft && (
                <tr><td>+</td><td><input type="text" name="newq" placeholder="문항 직접 추가하기" /></td><td><DimSelect name="newdim" value="grow" /></td><td /></tr>
              )}
            </tbody>
          </table>
        </div>
        {draft && <p className="note" style={{ marginTop: 12 }}>좋은 문항은 팀원이 눈으로 볼 수 있는 행동 하나만 묻습니다. &quot;훌륭한 리더다&quot;보다 &quot;회의에서 구성원이 먼저 말할 기회를 준다&quot;가 좋습니다.</p>}
        {draft && <button className="btn gh" style={{ marginTop: 12 }}>문항 저장</button>}
      </form>

      <form className="card" action={saveTargets}>
        <input type="hidden" name="id" value={sv.id} />
        <h2>받는 리더와 팀원</h2>
        {draft && (
          <div className="chips" style={{ gap: 12, marginBottom: 10 }}>
            {leaders.map((l) => <label key={l.id} style={{ margin: 0, fontWeight: 500, color: "var(--ink)" }}><input type="checkbox" name="leader" value={l.id} defaultChecked={sv.targets.some((t) => t.leaderId === l.id)} /> {l.name}</label>)}
          </div>
        )}
        {sv.targets.length === 0 && <p className="mute">리더를 고르고 저장하면 팀원 이메일을 넣을 칸이 생깁니다.</p>}
        {sv.targets.map((t) => {
          const done = t.raters.filter((r) => r.submittedAt).length;
          return (
            <div key={t.id} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
              <div className="row">
                <b>{t.leader.name} <span className="mute">{t.leader.title}</span></b>
                <div className="chips">
                  <span className={`chip ${t.selfDoneAt ? "ok" : "gray"}`}>본인 {t.selfDoneAt ? "응답 완료" : "대기"}</span>
                  <span className={`chip ${done >= min ? "ok" : "warn"}`}>팀원 {done}/{t.raters.length}명</span>
                </div>
              </div>
              {sv.status !== "CLOSED" && (
                <>
                  <label htmlFor={`raters:${t.id}`}>팀원 이메일 추가 (쉼표나 줄바꿈으로 구분, {min}명 이상)</label>
                  <textarea id={`raters:${t.id}`} name={`raters:${t.id}`} rows={2} placeholder="member1@company.com, member2@company.com" />
                </>
              )}
              {t.raters.length > 0 && <p className="mute" style={{ marginTop: 6 }}>등록된 팀원 {t.raters.length}명. 누가 답했는지는 보여 주지 않습니다.</p>}
            </div>
          );
        })}
        {sv.status !== "CLOSED" && (
          <>
            <label htmlFor="due">마감일</label>
            <input id="due" name="due" type="date" defaultValue={sv.dueAt ? sv.dueAt.toISOString().slice(0, 10) : ""} style={{ maxWidth: 220 }} />
            <button className="btn gh" style={{ marginTop: 12, display: "flex" }}>저장</button>
          </>
        )}
      </form>

      {draft && (
        <form className="card" action={launchSurvey}>
          <input type="hidden" name="id" value={sv.id} />
          <h2>배포</h2>
          <p className="sub">리더에게는 앱 셀프 체크 안내가, 팀원에게는 로그인 없이 답하는 개인 링크가 메일로 갑니다.</p>
          {sv.source === "AI" && <label style={{ fontWeight: 500, color: "var(--ink)" }}><input type="checkbox" name="reviewed" /> AI가 만든 문항을 모두 읽고, 리더를 평가하는 표현이 없는지 확인했습니다</label>}
          <div className="row" style={{ marginTop: 12, justifyContent: "flex-start" }}>
            <button className="btn">배포하기</button>
          </div>
        </form>
      )}
      {draft && <form action={deleteSurvey}><input type="hidden" name="id" value={sv.id} /><button className="btn danger sm">이 설문 삭제</button></form>}

      {sv.status === "LIVE" && (
        <div className="card">
          <h2>진행 관리</h2>
          <div className="row" style={{ justifyContent: "flex-start" }}>
            <form action={remindSurvey}><input type="hidden" name="id" value={sv.id} /><button className="btn gh">안 한 사람에게 다시 알림</button></form>
            <form action={closeSurvey}><input type="hidden" name="id" value={sv.id} /><button className="btn">마감하고 결과 반영</button></form>
          </div>
          <p className="mute" style={{ marginTop: 10 }}>팀원 링크는 &quot;보낸 메일&quot;에서도 확인할 수 있습니다. 예: <span className="copy">{appUrl()}/r/…</span></p>
        </div>
      )}
    </>
  );
}
