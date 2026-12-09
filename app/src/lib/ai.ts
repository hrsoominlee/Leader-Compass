import Anthropic from "@anthropic-ai/sdk";

// 실제 AI 호출. ANTHROPIC_API_KEY가 없거나 호출이 실패하면 null을 돌려주고, 부르는 쪽이 대체 동작을 한다.
export const aiReady = () => !!process.env.ANTHROPIC_API_KEY;
const model = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export async function aiText(system: string, user: string, maxTokens = 1200): Promise<string | null> {
  if (!aiReady()) return null;
  try {
    const res = await getClient().messages.create({
      model: model(), max_tokens: maxTokens, system,
      messages: [{ role: "user", content: user }],
    });
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return text || null;
  } catch (e) {
    console.error("AI 호출 실패", e);
    return null;
  }
}

export async function aiJson<T>(system: string, user: string, maxTokens = 1500): Promise<T | null> {
  const t = await aiText(system, user, maxTokens);
  if (!t) return null;
  const m = t.match(/[\[{][\s\S]*[\]}]/);
  if (!m) return null;
  try { return JSON.parse(m[0]) as T; } catch { return null; }
}
