import type Anthropic from "@anthropic-ai/sdk";
import { db } from "./db";
import { aiJsonWith, aiText } from "./ai";
import { parseFile } from "./importer";

// 어떤 진단이든(호건, MBTI, 콘페리, 버크만, 사내 360 등) 같은 틀로 다룬다:
// 진단 이름, 받은 시기, 강점, 개발 영역, 리스크, 결과지에 적힌 주요 내용.
export type DiagSummary = { name?: string; takenOn?: string; strengths: string[]; devAreas: string[]; risks: string[]; detail: string };

export const ACCEPT = ".pdf,.xlsx,.csv,.txt";
export const KIND_LABEL: Record<string, string> = { FILE: "결과지", BULK: "엑셀 일괄", SURVEY: "앱 설문" };

const RULES = `규칙
- 결과지에 실제로 적힌 내용만 근거로 쓴다. 진단 회사의 해석 매뉴얼이나 일반적으로 알려진 유형 설명을 덧붙이지 않는다. 결과지 문장을 길게 그대로 옮기지 않고 짧게 풀어 쓴다.
- 결과지에 없는 항목은 빈 배열로 둔다. 추측하지 않는다.
- 육성 목적의 요약이다. 평가, 적합·부적합 판단, 의학적 표현을 쓰지 않는다.
- 팀원·평가자 개인을 알아볼 수 있는 정보(이름, 개별 응답)는 빼고 쓴다.
- 각 항목은 한 문장, 40자 안팎, 존댓말이 아닌 명사형 끝맺음(예: "팀원 의견을 끝까지 듣는 편").
출력: JSON 하나만. {"name":"진단 이름(결과지에 적힌 대로, 모르면 빈 문자열)","takenOn":"받은 시기 YYYY-MM(모르면 빈 문자열)","strengths":["최대 4개"],"devAreas":["최대 4개"],"risks":["압박·스트레스 상황에서 나타날 수 있는 행동, 최대 3개"],"detail":"결과지의 주요 점수·유형·코멘트를 600자 안에서 정리"}`;

const clean = (a: unknown, n: number) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, n) : []);

// 결과지 파일을 AI가 읽고 요약한다. AI가 연결되지 않았으면 null(HR이 직접 적는다).
export async function summarizeFile(fileName: string, buf: ArrayBuffer, hint: string): Promise<DiagSummary | null> {
  const system = `너는 기업 HR을 돕는 도우미다. 리더 한 명의 리더십·성격 진단 결과지를 읽고 리더 육성용으로 요약한다.\n${RULES}`;
  const content: Anthropic.ContentBlockParam[] = [];
  if (/\.pdf$/i.test(fileName)) {
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(buf).toString("base64") } });
  } else {
    let text = "";
    if (/\.(xlsx|csv)$/i.test(fileName)) {
      const rows = await parseFile(fileName, buf);
      text = rows.slice(0, 200).map((r) => Object.entries(r).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" | ")).join("\n");
    } else text = new TextDecoder("utf-8").decode(buf);
    content.push({ type: "text", text: `결과지 내용(${fileName})\n${text.slice(0, 60000)}` });
  }
  content.push({ type: "text", text: `HR이 적은 진단 이름: ${hint || "(없음)"}\n위 결과지를 요약해 주세요.` });
  const r = await aiJsonWith<Partial<DiagSummary>>(system, content, 2000);
  if (!r) return null;
  return { name: typeof r.name === "string" ? r.name.slice(0, 80) : "", takenOn: typeof r.takenOn === "string" ? r.takenOn.slice(0, 20) : "", strengths: clean(r.strengths, 4), devAreas: clean(r.devAreas, 4), risks: clean(r.risks, 3), detail: typeof r.detail === "string" ? r.detail.slice(0, 1500) : "" };
}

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

export function diagText(ds: D[]) {
  if (!ds.length) return "받은 진단: 없음";
  return "받은 진단(HR 확인 완료)\n" + ds.map((d) => [
    `[${d.name}${d.takenOn ? ` · ${d.takenOn}` : ""}]`,
    d.strengths.length ? `강점: ${d.strengths.join("; ")}` : "",
    d.devAreas.length ? `개발 영역: ${d.devAreas.join("; ")}` : "",
    d.risks.length ? `리스크: ${d.risks.join("; ")}` : "",
    d.detail ? `주요 내용: ${d.detail}` : "",
  ].filter(Boolean).join("\n")).join("\n\n");
}

// 진단이 둘 이상이면 진단 사이를 잇는 종합 해석을 만든다. 진단 목록이 바뀔 때만 다시 만든다.
export async function synthesis(leader: { id: string; name: string; synth: string; synthKey: string }, ds: D[]) {
  if (ds.length < 2) return null;
  const key = ds.map((d) => `${d.id}:${d.confirmedAt?.getTime() ?? 0}`).sort().join(",");
  if (leader.synthKey === key && leader.synth) return leader.synth;
  const t = await aiText(
    `너는 리더 육성 코치다. 한 리더가 받은 여러 진단의 요약을 보고, 진단 사이에서 반복되거나 서로 보완하는 점을 찾는다.
규칙: 아래 요약에 있는 내용만 쓴다. 각 문장 끝에 근거 진단 이름을 괄호로 단다(예: "(Hogan HPI, 사내 360)"). 진단끼리 어긋나는 점이 있으면 그대로 적는다. 더 받아야 할 진단은 권하지 않는다. 평가·적합 판단을 하지 않는다. 마크다운 기호 없이 존댓말로, "반복해서 보이는 점" 2~3문장, "함께 보면 새로 보이는 점" 1~2문장, 400자 안팎.`,
    `${leader.name}님의 진단 요약\n\n${diagText(ds)}`, 900);
  if (!t) return null;
  await db.user.update({ where: { id: leader.id }, data: { synth: t, synthKey: key } });
  return t;
}
