import { db } from "./db";
import { aiText } from "./ai";
import { diagText, SYNTH_SYSTEM, synthUser } from "./coach";
import { citedAnswer } from "./citations";
import { leaderDiagnostics } from "./diag-scores";
import { factsOf, structuredDiagText } from "./diag-text";

export { summarizeFile, type DiagSummary } from "./summarize";
export { diagText, citedAnswer };
import type { DiagSummary } from "./summarize";

export const ACCEPT = ".pdf,.xlsx,.csv,.txt";
export const KIND_LABEL: Record<string, string> = { FILE: "결과지", BULK: "엑셀 일괄", SURVEY: "앱 설문" };

// 점수형 결과(엑셀 일괄, 앱 설문)는 점수로 바로 요약한다.
// 팀원 주관식 코멘트는 여기(Diagnostic.detail, HR 진단 확인 화면에 보임)에 넣지 않는다.
// 코멘트는 LeaderComment에만 두고 리더 본인 화면과 리더 코칭 프롬프트(commentText)에서만 쓴다.
export type ScoreItem = { label: string; self: number | null; others: number | null };
export function summaryFromScores(items: ScoreItem[]): DiagSummary {
  const xs = items.filter((x) => x.others != null).sort((a, b) => b.others! - a.others!);
  const flat = xs.length < 2 || xs[0].others! - xs[xs.length - 1].others! < 0.3; // 영역 간 차이가 거의 없으면 강점·개발 영역을 나누지 않는다
  const hi = flat ? [] : xs.slice(0, 2).filter((x) => x.others! > xs[xs.length - 1].others!);
  const lo = flat ? [] : xs.slice(-2).reverse().filter((x) => !hi.includes(x));
  const gap = xs.filter((x) => x.self != null && x.self - x.others! >= 0.8).sort((a, b) => (b.self! - b.others!) - (a.self! - a.others!)).slice(0, 2);
  return {
    strengths: hi.map((x) => `${x.label} (팀원 ${x.others}점)`),
    devAreas: [...lo.map((x) => `${x.label} (팀원 ${x.others}점)`), ...gap.filter((g) => !lo.includes(g)).map((x) => `${x.label}: 본인 ${x.self}점, 팀원 ${x.others}점으로 본인 생각과 차이`)],
    risks: [],
    detail: [flat ? "영역 사이 점수 차이가 크지 않음." : "", xs.map((x) => `${x.label} 본인 ${x.self ?? "-"} / 팀원 ${x.others}`).join(", ")].filter(Boolean).join("\n"),
  };
}

export const confirmedDiags = (leaderId: string) =>
  db.diagnostic.findMany({ where: { leaderId, status: "CONFIRMED" }, orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }] });

// 리더 본인 코칭용 팀원 코멘트(익명). 리더 본인 요청(sendChat)에서만 부른다. HR 화면에는 쓰지 않는다.
export async function commentText(orgId: string, leaderId: string, n = 6) {
  const cm = await db.leaderComment.findMany({ where: { orgId, leaderId }, orderBy: { id: "desc" }, take: n, select: { text: true } });
  return cm.length ? `팀원 코멘트(익명, 리더 본인만 봄): ${cm.map((c) => `"${c.text.replace(/\s+/g, " ").slice(0, 200)}"`).join(" ")}` : "";
}

type D = Awaited<ReturnType<typeof confirmedDiags>>[number];

// 진단이 둘 이상이면 진단 사이를 잇는 종합 해석을 만든다. 진단 목록이 바뀔 때만 다시 만든다.
// 문맥은 확정된 점수 표(구조화 전 진단은 이전 방식 요약)이고, 답은 인용 검사기로 거른다.
// ds(confirmedDiags)는 화면 호출 모양을 유지하려고 받는다. 실제 문맥은 leaderDiagnostics(회사·확정·가림 적용)로 다시 읽는다.
export async function synthesis(leader: { id: string; orgId: string; name: string; synth: string; synthKey: string }, ds: D[]) {
  if (ds.length < 2) return null;
  const sd = await leaderDiagnostics(leader.orgId, leader.id);
  if (sd.length < 2) return null;
  const key = "v2|" + sd.map((d) => `${d.id}:${d.confirmedAt?.getTime() ?? 0}`).sort().join(",");
  if (leader.synthKey === key && leader.synth) return leader.synth;
  const user = synthUser(leader.name, structuredDiagText(sd));
  const r = await citedAnswer((note) => aiText(SYNTH_SYSTEM, user + note, 3000), factsOf(sd));
  if (!r.text) return null;
  await db.user.update({ where: { id: leader.id }, data: { synth: r.text, synthKey: key } });
  return r.text;
}
