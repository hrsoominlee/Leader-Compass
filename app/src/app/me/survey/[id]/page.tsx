import { Top } from "@/components/lc/Top";
import { redirect } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { QuestionFields } from "@/components/QuestionForm";
import { submitSelf } from "../../actions";

export default async function SelfSurvey({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireLeader(); const { id } = await params;
  const t = await db.surveyTarget.findFirst({ where: { id, leaderId: u.id }, include: { survey: { include: { questions: { orderBy: { order: "asc" } } } } } });
  if (!t || t.selfDoneAt || t.survey.status !== "LIVE") redirect("/me");
  return (
    <>
      <Top back="/me" title="설문" /><main><h1 className="t22">{t.survey.title}</h1>
      <p className="sub" style={{ margin: "6px 0 12px" }}>요즘 내 모습에 가장 가까운 숫자를 골라 주세요. 팀원 응답과 비교해 &quot;내가 보는 나&quot;와 &quot;팀이 보는 나&quot;의 차이를 보여 드립니다.</p>
      <form action={submitSelf} className="card">
        <input type="hidden" name="id" value={t.id} />
        <QuestionFields questions={t.survey.questions} self />
        <button className="btn full" style={{ marginTop: 16 }}>제출하기</button>
      </form>
    </main></>
  );
}
