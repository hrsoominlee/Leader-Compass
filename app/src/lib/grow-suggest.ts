// 성장 계획 시작 화면: HR이 확인한 진단만 근거로 AI가 바꿀 행동 3개를 제안한다(고정 행동 은행 없음, 2026-12-17 수민님 지시).
//
// ── 화면이 쓰는 방법(인터페이스) ──────────────────────────────────────────────
// suggestBehaviors(u, opts?) → SuggestResult
//   u: { id, orgId, name?, jd? }  세션의 리더(requireLeader 결과를 그대로 넘기면 된다). orgId·id로만 조회한다. jd는 무시하고 DB 값을 쓴다.
//   opts.refresh: true면 캐시를 무시하고 새로 만든다("다시 제안받기"). 화면 조회에서는 넘기지 않는다.
//   결과
//     { status: "ok", items: Suggestion[], basedOn: string[], createdAt: Date, fromCache: boolean }
//        items: { id, oldB, newB, metric, basis }  최대 3개(검사를 통과한 것만, 보통 3개)
//        basis: "진단 이름 · 개발 영역 '척도/영역 이름'" (서버가 입력 목록에서 조립, AI가 쓰지 않음)
//     { status: "no_diag", hasDiag: boolean }  확인된 진단이 없거나(hasDiag=false), 진단은 있지만 개발 영역·주의 항목이 없음(true)
//     { status: "ai_off" | "limit" | "error", message }  화면은 message를 보여 주고 "직접 쓰기"만 남긴다
//   캐시: 리더당 한 줄(GrowSuggestion). 키 = 확인된 진단 id:확인 시각 + (회사가 JD를 쓰면) JD 지문. 진단이 바뀌면 다음 조회 때 다시 만든다.
//   처음 만드는 조회는 AI를 기다린다(수 초~수십 초). 화면은 <Suspense>로 감싸 먼저 틀을 보이는 것을 권한다.
// getSuggestion(u, id) → Suggestion | null   목표 화면(/me/grow/goal?s=<id>) 미리 채우기용. 캐시만 읽는다(AI 호출 없음).
// 서버 액션 refreshSuggestionsAction() (app/me/grow-actions.ts) → SuggestResult. "다시 제안받기" 버튼. 하루 한도: AI_SUGGEST_PER_DAY(기본 5) + 회사 하루 한도.
// 계획 만들기: GoalForm이 origin=<제안 id>, basis를 보내면 confirmGoal이 제안 id로 서버 캐시의 basis를 다시 찾아 저장한다(클라이언트 basis를 믿지 않음).
// ────────────────────────────────────────────────────────────────────────
// 규칙: 결과지에 적힌 내용(개발 영역, 압박 상황 주의, 인식 차이, 이전 방식 요약의 개발 영역·리스크) 안에서만 제안한다. 추가 진단 권유, 평가 낱말,
// 성격·유형 이름, 점수 숫자, 진단 이름을 행동 문장에 넣지 않는다. 검사에 걸린 항목은 버린다. 팀원 개별 응답은 넣지 않는다(집계·가림 뒤 점수만).
import crypto from "node:crypto";
import { db } from "./db";
import { aiCall, aiReady, type AiResult } from "./ai";
import { suggestGate, withAi } from "./ai-limits";
import { leaderDiagnostics, type LeaderDiag } from "./diag-scores";
import { SIGNAL_LABEL, type SignalCategory } from "./diag-signals";

export type Suggestion = { id: string; oldB: string; newB: string; metric: string; basis: string };
export type SuggestResult =
  | { status: "ok"; items: Suggestion[]; basedOn: string[]; createdAt: Date; fromCache: boolean }
  | { status: "no_diag"; hasDiag: boolean }
  | { status: "ai_off" | "limit" | "error"; message: string };

/* ───────── 근거 목록(순수) ───────── */
export type SuggestEvidence = { ref: number; diag: string; category: string; label: string; detail: string };
const USE: SignalCategory[] = ["development", "pressure_watch", "perception_gap"];

// 확인된 진단 → 번호 붙은 근거 목록. 구조화 진단은 결과지 구분으로 뽑힌 주목 항목(개발 영역·압박 상황 주의·인식 차이),
// 이전 방식(줄글) 진단은 개발 영역·리스크 문장. 강점은 넣지 않는다(바꿀 행동의 근거가 아님).
export function suggestEvidence(ds: LeaderDiag[]): SuggestEvidence[] {
  const out: Omit<SuggestEvidence, "ref">[] = [];
  for (const d of ds) {
    if (d.legacySummary) {
      for (const t of d.legacySummary.devAreas) if (t.trim()) out.push({ diag: d.name, category: "개발 영역", label: t.trim().slice(0, 80), detail: "" });
      for (const t of d.legacySummary.risks) if (t.trim()) out.push({ diag: d.name, category: "리스크", label: t.trim().slice(0, 80), detail: "" });
    } else {
      for (const s of d.signals) if (USE.includes(s.category)) out.push({ diag: d.name, category: SIGNAL_LABEL[s.category], label: s.scaleLabel, detail: s.evidence });
    }
  }
  return out.slice(0, 12).map((e, i) => ({ ...e, ref: i + 1 }));
}

export const basisOf = (e: SuggestEvidence) => `${e.diag} · ${e.category} '${e.label}'`;

/* ───────── 프롬프트(순수) ───────── */
export const SUGGEST_SYSTEM = `너는 리더 육성 앱에서 리더가 90일 동안 바꿔 볼 행동을 제안한다. 리더가 하나를 골라 매일 했어요/못 했어요로 기록한다.
규칙
- 아래 "근거 목록"에 적힌 항목만 근거로 쓴다. 근거 목록에 없는 성향·점수·결과를 지어내지 않는다. 진단 회사의 척도 설명이나 유형 일반론을 끌어오지 않는다.
- 행동 하나는 근거 하나에서 나온다. ref에는 근거 목록의 번호를 적는다. 가능하면 서로 다른 근거를 쓴다.
- oldB: 근거가 가리키는 범위에서 리더가 지금 하고 있을 법한 행동. 다른 사람이 보고 알 수 있는 행동으로, "~한다"로 끝나는 짧은 말.
- newB: oldB 대신 할 새 행동. 다른 사람이 보고 했는지 안 했는지 알 수 있는 행동 한 문장. 상황과 동사를 넣고 "~하기"로 끝낸다. 40자 안팎, 60자를 넘기지 않는다. 내일 바로 할 수 있는 크기.
- metric: 하루를 마치며 했어요/못 했어요를 가를 기준 한 줄. "~했는지"로 끝낸다.
- 리더가 스스로 할 수 있는 행동만 쓴다. 팀원이 무엇을 하게 되는 결과는 행동이 아니다.
- 마음가짐·태도·노력·인식처럼 보이지 않는 것은 쓰지 않는다.
- 성격·유형 이름, 점수 숫자, 진단 이름, 평가·승진·보상 같은 인사 낱말을 행동 문장에 쓰지 않는다. 더 받을 진단이나 검사를 권하지 않는다.
- 책이나 해석 가이드의 예시 문장을 옮기지 말고, 이 리더의 근거(직무가 주어지면 직무 상황까지)에 맞춰 새로 쓴다.
- 존댓말 없이 짧은 평서형으로 쓴다.
- 행동을 5개 만들고 JSON만 답한다. 형식: {"items":[{"ref":번호,"oldB":"...","newB":"...","metric":"..."}]}`;

export function suggestUser(ev: SuggestEvidence[], jd: string) {
  const list = ev.map((e) => `${e.ref}. [${e.diag}] ${e.category}: ${e.label}${e.detail ? ` (${e.detail})` : ""}`).join("\n");
  return `근거 목록(HR이 확인한 진단에서 결과지가 스스로 구분한 항목)\n${list}\n${jd ? `\n리더의 직무(JD, 상황을 고를 때만 참고)\n${jd.slice(0, 1500)}\n` : ""}\n행동 5개를 JSON으로 답하세요.`;
}

/* ───────── 검사(순수) ───────── */
const EVAL = /(승진|보상|연봉|인사 ?평가|고과|징계|저성과|부적합|적합|탈락|성과급|등급)/;
const LABEL = /\b[EI][NS][TF][JP]\b|외향|내향|[가-힣]+형 ?(리더|사람|인 )|성격|기질/;
const DIAG = /(진단|검사|결과지|점수|척도)/;
const INNER = /(마음가짐|마음|태도|의지|노력|신경 ?쓰|열심히|인식하기|자각|명심|느끼기|생각하기|다짐)/;
const end = (s: string) => s.trim().replace(/[.!?。"'”]+$/, "");
const clean = (v: unknown, n = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

// 행동 한 개의 규칙 위반 이유. 빈 배열이면 통과.
export function suggestionProblems(x: { oldB: string; newB: string; metric: string }): string[] {
  const r: string[] = [];
  const all = `${x.oldB} ${x.newB} ${x.metric}`;
  if (!x.oldB || !x.newB || !x.metric) r.push("빈 칸");
  if (x.newB.length > 80) r.push("새 행동 80자 초과");
  if (x.oldB.length > 80 || x.metric.length > 80) r.push("예전 행동·기준 80자 초과");
  if (x.newB && !/[가-힣](기|다)$/.test(end(x.newB))) r.push("새 행동이 동사로 끝나지 않음");
  if (x.oldB && !/다$/.test(end(x.oldB))) r.push("예전 행동이 '~한다'가 아님");
  if (x.metric && !/지$/.test(end(x.metric))) r.push("기준이 '~했는지'가 아님");
  if (INNER.test(x.newB)) r.push("새 행동이 보이지 않는 마음·태도");
  if (EVAL.test(all)) r.push("평가·인사 낱말");
  if (LABEL.test(all)) r.push("성격·유형 이름");
  if (DIAG.test(all)) r.push("진단·점수 언급");
  if (/\d+(\.\d+)?\s*점/.test(all)) r.push("점수 숫자");
  if (x.newB && end(x.newB) === end(x.oldB)) r.push("예전 행동과 같음");
  return r;
}

export type Parsed = { items: Omit<Suggestion, "id">[]; dropped: { text: string; reasons: string[] }[] };

// AI 답(JSON) → 검사를 통과한 행동 최대 3개. 서로 다른 근거를 먼저 고르고, 모자라면 같은 근거로 채운다.
export function parseSuggestions(raw: string | null, ev: SuggestEvidence[]): Parsed {
  const dropped: Parsed["dropped"] = [];
  let arr: unknown[] = [];
  try {
    const m = raw?.match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : null;
    arr = Array.isArray(j?.items) ? j.items : [];
  } catch { arr = []; }
  const ok: (Omit<Suggestion, "id"> & { ref: number })[] = [];
  for (const it of arr) {
    const o = (it ?? {}) as Record<string, unknown>;
    const x = { oldB: clean(o.oldB), newB: clean(o.newB), metric: clean(o.metric) };
    const e = ev.find((v) => v.ref === Number(o.ref));
    const reasons = suggestionProblems(x);
    if (!e) reasons.push("근거 번호가 목록에 없음");
    if (ok.some((y) => end(y.newB) === end(x.newB))) reasons.push("중복");
    if (reasons.length) { dropped.push({ text: x.newB || JSON.stringify(o).slice(0, 80), reasons }); continue; }
    ok.push({ ...x, basis: basisOf(e!), ref: e!.ref });
  }
  const first = ok.filter((x, i) => ok.findIndex((y) => y.ref === x.ref) === i);
  const pick = [...first, ...ok.filter((x) => !first.includes(x))].slice(0, 3);
  return { items: pick.map(({ ref: _r, ...x }) => x), dropped };
}

const retryNote = (d: Parsed["dropped"]) =>
  `\n\n앞 답에서 규칙에 걸린 항목: ${d.slice(0, 6).map((x) => `"${x.text}"(${x.reasons.join(", ")})`).join("; ")}. 규칙을 지켜 5개를 다시 만드세요.`;

// AI로 제안 만들기(DB 없음). 앱과 품질 점검(scripts/ai-check.ts)이 같은 길을 쓴다. 통과 2개 미만이면 한 번 다시 만든다.
export async function suggestFromEvidence(ev: SuggestEvidence[], jd: string): Promise<{ items: Omit<Suggestion, "id">[]; info: AiResult; raw: string | null; dropped: Parsed["dropped"] }> {
  const user = suggestUser(ev, jd);
  let info = await aiCall(SUGGEST_SYSTEM, user, 4000);
  let p = parseSuggestions(info.text, ev);
  const raw1 = info.text;
  if (info.text && p.items.length < 2) {
    const r2 = await aiCall(SUGGEST_SYSTEM, user + retryNote(p.dropped), 4000);
    const p2 = parseSuggestions(r2.text, ev);
    if (p2.items.length > p.items.length) { info = r2; p = { items: p2.items, dropped: [...p.dropped, ...p2.dropped] }; }
  }
  return { items: p.items, info, raw: info.text ?? raw1, dropped: p.dropped };
}

/* ───────── 캐시 키 ───────── */
const fp = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
export function suggestKey(ds: { id: string; confirmedAt: Date | null }[], jd: string) {
  return "v1|" + ds.map((d) => `${d.id}:${d.confirmedAt?.getTime() ?? 0}`).sort().join(",") + (jd ? `|jd:${fp(jd)}` : "");
}

const asItems = (v: unknown): Suggestion[] =>
  (Array.isArray(v) ? v : []).filter((x): x is Suggestion => !!x && typeof x === "object" && typeof (x as Suggestion).id === "string" && typeof (x as Suggestion).newB === "string");

/* ───────── 화면용(DB) ───────── */
export type SuggestUser = { id: string; orgId: string; name?: string; jd?: string };

const MSG = {
  aiOff: "지금은 AI 제안을 만들 수 없어요. 직접 써서 시작할 수 있어요.",
  error: "제안을 만들지 못했어요. 잠시 뒤 다시 받거나 직접 써서 시작해 주세요.",
};

export async function suggestBehaviors(u: SuggestUser, opts: { refresh?: boolean; now?: Date } = {}): Promise<SuggestResult> {
  const me = await db.user.findFirst({ where: { id: u.id, orgId: u.orgId, role: "LEADER" }, select: { jd: true, org: { select: { useJd: true } } } });
  if (!me) return { status: "error", message: MSG.error };
  const jd = me.org.useJd ? me.jd.trim() : "";
  const ds = await leaderDiagnostics(u.orgId, u.id);
  const ev = suggestEvidence(ds);
  if (!ev.length) return { status: "no_diag", hasDiag: ds.length > 0 };
  const basedOn = [...new Set(ev.map((e) => e.diag))];
  const key = suggestKey(ds, jd);
  const cache = await db.growSuggestion.findFirst({ where: { leaderId: u.id, orgId: u.orgId } });
  if (!opts.refresh && cache?.key === key) {
    const items = asItems(cache.items);
    if (items.length) return { status: "ok", items, basedOn, createdAt: cache.updatedAt, fromCache: true };
  }
  if (!aiReady()) return { status: "ai_off", message: MSG.aiOff };
  const gate = await suggestGate(u, opts.now);
  if (!gate.ok) return { status: "limit", message: gate.reason };
  const r = await withAi({ orgId: u.orgId, userId: u.id, kind: "suggest" }, () => suggestFromEvidence(ev, jd));
  if (r.info.limited) return { status: "limit", message: r.info.error ?? MSG.error };
  if (!r.items.length) return { status: "error", message: MSG.error };
  const items: Suggestion[] = r.items.map((x, i) => ({ id: `s-${fp(`${key}|${Date.now()}|${i}|${x.newB}`)}`, ...x }));
  const row = await db.growSuggestion.upsert({
    where: { leaderId: u.id },
    create: { orgId: u.orgId, leaderId: u.id, key, items },
    update: { key, items },
  });
  return { status: "ok", items, basedOn, createdAt: row.updatedAt, fromCache: false };
}

// 목표 화면 미리 채우기·계획 만들기 때 제안 한 개(캐시만, AI 호출 없음). 본인·회사 것만.
export const isSuggestionId = (id: string) => /^s-[0-9a-f]{12}$/.test(id);
export async function getSuggestion(u: { id: string; orgId: string }, id: string): Promise<Suggestion | null> {
  if (!isSuggestionId(id)) return null;
  const c = await db.growSuggestion.findFirst({ where: { leaderId: u.id, orgId: u.orgId }, select: { items: true } });
  return asItems(c?.items).find((x) => x.id === id) ?? null;
}
