import { summaryFromScores } from "./diagnostics";
import { writeInhouse360FromLeaderScores } from "./diag-scores";
import { db } from "./db";
import { aiJson } from "./ai";
import { DIMS, isDim } from "./dims";

export type Q = { text: string; dim: string; open?: boolean };

export const BANK: Q[] = [
  { text: "우리 팀이 왜 이 일을 하는지 말로 설명한다.", dim: "dir" },
  { text: "약속한 결과는 끝까지 책임진다.", dim: "exec" },
  { text: "구성원에게 새로 배울 수 있는 일을 맡긴다.", dim: "grow" },
  { text: "다른 부서와 정보를 먼저 나눈다.", dim: "collab" },
  { text: "반대 의견도 끝까지 듣는다.", dim: "comm" },
  { text: "변화가 필요한 이유를 구성원이 납득하게 설명한다.", dim: "change" },
  { text: "실수를 탓하기보다 다음에 무엇을 바꿀지 함께 찾는다.", dim: "grow" },
  { text: "회의에서 구성원이 먼저 말할 기회를 준다.", dim: "comm" },
  { text: "우선순위가 바뀌면 이유와 함께 바로 알려 준다.", dim: "dir" },
  { text: "구성원이 가져온 문제에 답을 주기 전에 생각을 먼저 묻는다.", dim: "grow" },
  { text: "이 리더가 계속했으면 하는 것 하나, 바꿨으면 하는 것 하나를 적어 주세요.", dim: "cmt", open: true },
];

// JD에 없는 정보가 있어도 쓸 수 있는 기본 문항(AI를 쓸 수 없을 때)
function fallbackQuestions(jd: string): Q[] {
  const base = BANK.filter((q) => !q.open).slice(0, 7);
  const line = jd.split(/\n|\.|·/).map((x) => x.trim()).find((x) => x.length > 6);
  if (line) base[0] = { text: `"${line.slice(0, 40)}"을(를) 왜 해야 하는지 팀이 이해하게 설명한다.`, dim: "dir" };
  return [...base, BANK[BANK.length - 1]];
}

export async function generateQuestions(jd: string, principles: string): Promise<{ qs: Q[]; ai: boolean }> {
  const res = await aiJson<{ q: string; d: string }[]>(
    "너는 리더십 다면 설문 문항 설계자다. 리더 본인과 팀원이 같은 문항에 5점 척도로 답한다. 결과는 리더 육성에만 쓰고 평가에 쓰지 않는다. JSON 배열 하나만 출력한다.",
    `아래 직무기술서와 회사가 리더에게 바라는 점을 보고, 이 자리에서 실제로 필요한 리더 행동을 묻는 5점 척도 문항 7개와 주관식 1개를 만든다.
규칙
- 한 문항에는 팀원이 관찰할 수 있는 행동 하나만 담는다. 두 행동을 "~하고 ~한다"로 묶지 않는다.
- "~한다"로 끝나는 짧은 평서문. 사람을 평가하거나 낙인찍는 표현, 성격 판단을 쓰지 않는다.
- 각 문항의 영역(d)은 ${Object.entries(DIMS).map(([k, v]) => `${k}(${v})`).join(", ")} 중 하나. 주관식은 cmt. 6개 영역이 고르게 들어가게 한다.
- 출력: [{"q":"문항","d":"영역"}]

직무기술서
${jd || "(없음)"}

회사가 리더에게 바라는 점
${principles || "(없음)"}`,
  );
  const qs = (res ?? [])
    .filter((x) => x && typeof x.q === "string" && x.q.trim())
    .map((x) => ({ text: x.q.trim(), dim: isDim(x.d) || x.d === "cmt" ? x.d : "grow", open: x.d === "cmt" }));
  if (qs.length >= 4) return { qs: qs.slice(0, 12), ai: true };
  return { qs: fallbackQuestions(jd), ai: false };
}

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
