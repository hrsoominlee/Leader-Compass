import { summaryFromScores } from "./diagnostics";
import { writeInhouse360FromLeaderScores } from "./diag-scores";
import { db } from "./db";
import { DIMS } from "./dims";

export { BANK, generateQuestions, type Q } from "./survey-gen";

// 팀원 링크 응답 저장(G3). 응답은 응답자(Rater)와 잇지 않고 fromRater만 남긴다.
// 한 링크에 한 번: 아직 제출 전일 때만 제출 시각을 채우고, 그 경우에만 응답을 쓴다(동시에 두 번 눌러도 한 번만). 저장했으면 true.
export async function submitRaterAnswers(raterId: string, targetId: string, answers: { questionId: string; value: number | null; text: string | null }[]) {
  return db.$transaction(async (tx) => {
    const mark = await tx.rater.updateMany({ where: { id: raterId, targetId, submittedAt: null }, data: { submittedAt: new Date() } });
    if (mark.count !== 1) return false;
    await tx.response.createMany({ data: answers.filter((a) => a.value != null || a.text).map((a) => ({ ...a, targetId, fromRater: true })) });
    return true;
  });
}

const avg = (a: number[]) => (a.length ? Math.round((a.reduce((p, c) => p + c, 0) / a.length) * 10) / 10 : null);

// 설문 마감: 리더별로 팀원 응답이 기준(minRaters) 이상이면 영역별 점수와 코멘트를 저장한다.
export async function closeAndAggregate(surveyId: string) {
  const sv = await db.survey.findUniqueOrThrow({
    where: { id: surveyId },
    include: { org: true, questions: true, targets: { include: { raters: true, responses: true } } },
  });
  const qmap = new Map(sv.questions.map((q) => [q.id, q]));
  const result: { leaderId: string; raters: number; applied: boolean }[] = [];
  for (const t of sv.targets) {
    // 팀원 응답은 응답자와 연결되어 있지 않다(fromRater). 응답은 제출한 링크에서만 생기므로 제출 수 = 응답한 팀원 수.
    const done = t.raters.filter((r) => r.submittedAt).length;
    const applied = done >= sv.org.minRaters;
    result.push({ leaderId: t.leaderId, raters: done, applied });
    if (!applied) continue;
    await db.leaderScore.deleteMany({ where: { leaderId: t.leaderId, refId: sv.id } });
    await db.leaderComment.deleteMany({ where: { leaderId: t.leaderId, refId: sv.id } });
    for (const dim of Object.keys(DIMS)) {
      const rs = t.responses.filter((r) => qmap.get(r.questionId)?.dim === dim && r.value != null);
      const self = avg(rs.filter((r) => !r.fromRater).map((r) => r.value!));
      const others = avg(rs.filter((r) => r.fromRater).map((r) => r.value!));
      if (others == null) continue;
      await db.leaderScore.create({ data: { orgId: sv.orgId, leaderId: t.leaderId, source: sv.source, refId: sv.id, label: sv.title, dim, self, others, raters: done } });
    }
    // 코멘트는 순서를 섞어 누가 썼는지 알기 어렵게 저장한다.
    const texts = t.responses.filter((r) => r.fromRater && r.text?.trim()).map((r) => r.text!.trim());
    texts.sort(() => Math.random() - 0.5);
    for (const text of texts) await db.leaderComment.create({ data: { orgId: sv.orgId, leaderId: t.leaderId, source: sv.source, refId: sv.id, text } });
    const sc = await db.leaderScore.findMany({ where: { leaderId: t.leaderId, refId: sv.id } });
    const sm = summaryFromScores(sc.map((x) => ({ label: DIMS[x.dim as keyof typeof DIMS] ?? x.dim, self: x.self, others: x.others })));
    await db.diagnostic.deleteMany({ where: { leaderId: t.leaderId, refId: sv.id } });
    const dg = await db.diagnostic.create({ data: { orgId: sv.orgId, leaderId: t.leaderId, name: sv.title, takenOn: new Date().toISOString().slice(0, 7), kind: "SURVEY", refId: sv.id, ...sm, status: "CONFIRMED", confirmedAt: new Date() } });
    await writeInhouse360FromLeaderScores(sv.orgId, dg.id); // 구조화 점수 줄(사내 360)
  }
  await db.survey.update({ where: { id: sv.id }, data: { status: "CLOSED", closedAt: new Date() } });
  return result;
}
