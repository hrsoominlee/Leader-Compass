import { db } from "@/lib/db";
import { QuestionFields } from "@/components/QuestionForm";
import { submitRater } from "../actions";

export default async function RaterPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params; const { e } = await searchParams;
  const r = await db.rater.findUnique({ where: { token }, include: { target: { include: { leader: true, survey: { include: { org: true, questions: { orderBy: { order: "asc" } } } } } } } });
  const box = (t: string, d: string) => <div className="auth"><div className="card"><h1>{t}</h1><p className="sub" style={{ marginTop: 6 }}>{d}</p></div></div>;
  if (!r) return box("링크를 찾을 수 없습니다", "받은 메일의 링크를 다시 확인해 주세요.");
  if (r.submittedAt) return box("응답해 주셔서 감사합니다", "답변은 다른 팀원 답변과 합쳐져, 누가 썼는지 알 수 없게 전달됩니다.");
  const sv = r.target.survey;
  if (sv.status !== "LIVE") return box("마감된 설문입니다", "응답 기간이 끝났습니다.");
  return (
    <div className="me" style={{ paddingBottom: 30 }}>
      <div className="brand"><i />Leader Compass</div>
      <h1>{r.target.leader.name}님 리더십 설문</h1>
      <p className="sub" style={{ margin: "6px 0 12px" }}>{sv.org.name} · 약 3분</p>
      <div className="okbox" style={{ marginBottom: 12 }}>
        이 설문은 {r.target.leader.name}님의 성장을 돕기 위한 것입니다. 답변은 {sv.org.minRaters}명 이상 모였을 때만 합쳐서 보여 주고, 누가 어떻게 답했는지는 리더와 HR 모두 볼 수 없습니다. 평가에는 쓰지 않습니다.
      </div>
      <form action={submitRater} className="card">
        <input type="hidden" name="token" value={token} />
        <p className="mute">최근 3개월 동안 본 모습에 가장 가까운 숫자를 골라 주세요.</p>
        <QuestionFields questions={sv.questions} />
        {e && <p className="err">모든 척도 문항에 답해 주세요.</p>}
        <button className="btn full" style={{ marginTop: 16 }}>제출하기</button>
      </form>
    </div>
  );
}
