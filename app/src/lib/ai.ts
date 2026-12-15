import Anthropic from "@anthropic-ai/sdk";
import { aiScope, orgGate, recordUsage } from "./ai-limits";

// 실제 AI 호출. ANTHROPIC_API_KEY가 없거나 호출이 실패하면 null을 돌려주고, 부르는 쪽이 대체 동작을 한다.
export const aiReady = () => !!process.env.ANTHROPIC_API_KEY;
const model = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

let client: Anthropic | null = null;
// 실패 시 SDK가 2번 더 시도한다(과부하 529, 일시 오류). 한 번 시도의 기다림은 아래 시간으로 끊는다.
const getClient = () => (client ??= new Anthropic({ maxRetries: 2 }));
const TIMEOUT_MS = { short: 60_000, normal: 120_000, long: 280_000 }; // long: 배포 함수 최대 300초 안

// 주의: Sonnet 5.5는 기본으로 생각(adaptive thinking)을 켜고, 생각에 쓴 토큰도 max_tokens 안에서 센다.
// 한국어 답은 토큰도 많이 든다. 그래서 max_tokens를 넉넉히 잡는다(쓴 만큼만 과금).
export type AiResult = {
  text: string | null;
  stopReason: string | null;
  truncated: boolean; // max_tokens에서 잘림
  outputTokens: number;
  error?: string; // 사람이 읽을 원인(키 값은 담지 않음)
  limited?: boolean; // 사용 한도 때문에 부르지 않음
};

// 오류 메시지에서 키처럼 보이는 문자열을 지운다.
const scrub = (s: string) => s.replace(/sk-ant-[A-Za-z0-9_\-]+/g, "[가림]").slice(0, 300);

function errText(e: unknown) {
  if (e instanceof Anthropic.APIError) return scrub(`API 오류 ${e.status ?? ""} ${e.message}`.trim());
  return scrub(e instanceof Error ? e.message : String(e));
}

// 마지막 호출 정보(품질 점검 스크립트가 보고서에 적을 때 쓴다).
let lastAi: AiResult | null = null;
export const lastAiResult = () => lastAi;

// stream: max_tokens가 크면(약 2만 이상) SDK가 비스트리밍 요청을 거부한다(10분 넘을 수 있음). 결과지 추출처럼 긴 출력은 스트리밍으로 받고 끝난 메시지만 쓴다.
async function call(system: string, content: string | Anthropic.ContentBlockParam[], maxTokens: number, stream = false): Promise<AiResult> {
  if (!aiReady()) return (lastAi = { text: null, stopReason: null, truncated: false, outputTokens: 0, error: "API 키 없음" });
  // 누가 부르는지(aiScope)가 있으면 회사 하루 한도를 확인하고 사용량을 남긴다. 코칭 질문 한도는 보내기 전에 chatGate가 확인한다.
  const sc = aiScope.getStore();
  if (sc && sc.kind !== "chat") {
    const g = await orgGate(sc.orgId);
    if (!g.ok) return (lastAi = { text: null, stopReason: null, truncated: false, outputTokens: 0, error: g.reason, limited: true });
  }
  try {
    const params = { model: model(), max_tokens: maxTokens, system, messages: [{ role: "user" as const, content }] };
    const timeout = stream ? TIMEOUT_MS.long : sc?.kind === "chat" ? TIMEOUT_MS.short : TIMEOUT_MS.normal;
    const res = stream ? await getClient().messages.stream(params, { timeout }).finalMessage() : await getClient().messages.create(params, { timeout });
    if (sc) await recordUsage(sc, res.usage.input_tokens, res.usage.output_tokens, true);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    const truncated = res.stop_reason === "max_tokens";
    const r: AiResult = { text: text || null, stopReason: res.stop_reason, truncated, outputTokens: res.usage.output_tokens };
    if (truncated) console.warn(`AI 답이 max_tokens(${maxTokens})에서 잘림: 출력 토큰 ${res.usage.output_tokens}, 글자 ${text.length}`);
    if (!text) r.error = truncated ? `빈 답: 생각에 토큰을 다 써서 max_tokens(${maxTokens})에서 잘림` : `빈 답(stop_reason ${res.stop_reason})`;
    else if (res.stop_reason === "refusal") r.error = "모델이 답을 거절함(refusal)";
    if (r.error) console.error("AI 호출 결과 없음:", r.error);
    return (lastAi = r);
  } catch (e) {
    const error = errText(e);
    console.error("AI 호출 실패:", error);
    if (sc) await recordUsage(sc, 0, 0, false);
    return (lastAi = { text: null, stopReason: null, truncated: false, outputTokens: 0, error });
  }
}

export const aiCall = (system: string, user: string, maxTokens = 3000) => call(system, user, maxTokens);

export async function aiText(system: string, user: string, maxTokens = 3000): Promise<string | null> {
  return (await call(system, user, maxTokens)).text;
}

function parseJson<T>(t: string | null, re: RegExp): T | null {
  const m = t?.match(re);
  if (!m) return null;
  try { return JSON.parse(m[0]) as T; } catch { return null; }
}

export async function aiJson<T>(system: string, user: string, maxTokens = 4000): Promise<T | null> {
  const r = await call(system, user, maxTokens);
  const v = parseJson<T>(r.text, /[\[{][\s\S]*[\]}]/);
  if (r.text && !v && lastAi) lastAi.error = r.truncated ? "JSON이 max_tokens에서 잘림" : "JSON으로 읽을 수 없음";
  return v;
}

// 파일(PDF 등)을 함께 보내는 호출. content는 Anthropic 메시지 블록 배열.
export async function aiJsonWith<T>(system: string, content: Anthropic.ContentBlockParam[], maxTokens = 6000): Promise<T | null> {
  const r = await call(system, content, maxTokens);
  const v = parseJson<T>(r.text, /\{[\s\S]*\}/);
  if (r.text && !v && lastAi) lastAi.error = r.truncated ? "JSON이 max_tokens에서 잘림" : "JSON으로 읽을 수 없음";
  return v;
}

// 긴 JSON 출력(결과지 척도 표 추출). 생각 토큰도 max_tokens 안에서 세므로 넉넉히 잡고 스트리밍으로 받는다.
export async function aiJsonLong<T>(system: string, content: Anthropic.ContentBlockParam[], maxTokens = 32000): Promise<T | null> {
  const r = await call(system, content, maxTokens, true);
  const v = parseJson<T>(r.text, /\{[\s\S]*\}/);
  if (r.text && !v && lastAi) lastAi.error = r.truncated ? "JSON이 max_tokens에서 잘림" : "JSON으로 읽을 수 없음";
  return v;
}
