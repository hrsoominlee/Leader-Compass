import type Anthropic from "@anthropic-ai/sdk";
import { aiJsonWith } from "./ai";
import { parseFile } from "./importer";
import { SUMMARY_SYSTEM, summaryAsk } from "./coach";

// 어떤 진단이든(호건, MBTI, 콘페리, 버크만, 사내 360 등) 같은 틀로 다룬다:
// 진단 이름, 받은 시기, 강점, 개발 영역, 리스크, 결과지에 적힌 주요 내용.
export type DiagSummary = { name?: string; takenOn?: string; strengths: string[]; devAreas: string[]; risks: string[]; detail: string };

const clean = (a: unknown, n: number) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, n) : []);

// 결과지 파일을 AI가 읽고 요약한다. AI가 연결되지 않았으면 null(HR이 직접 적는다). DB를 쓰지 않는다.
export async function summarizeFile(fileName: string, buf: ArrayBuffer, hint: string): Promise<DiagSummary | null> {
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
  content.push({ type: "text", text: summaryAsk(hint) });
  const r = await aiJsonWith<Partial<DiagSummary>>(SUMMARY_SYSTEM, content, 16000);
  if (!r) return null;
  return { name: typeof r.name === "string" ? r.name.slice(0, 80) : "", takenOn: typeof r.takenOn === "string" ? r.takenOn.slice(0, 20) : "", strengths: clean(r.strengths, 4), devAreas: clean(r.devAreas, 4), risks: clean(r.risks, 3), detail: typeof r.detail === "string" ? r.detail.slice(0, 1500) : "" };
}
